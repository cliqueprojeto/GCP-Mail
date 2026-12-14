//! Extração rápida de texto de anexos (PDF, DOCX, XLSX, PPTX, ODT/ODS/ODP, texto, CSV, HTML, RTF)
//! para pesquisa completa dentro de anexos via SQLite FTS5.
use std::io::{Cursor, Read};

use flate2::read::ZlibDecoder;
use mail_parser::{MessageParser, MimeHeaders};
use quick_xml::events::Event;
use quick_xml::Reader;

use super::parse::html_to_text;

const MAX_ATTACHMENT_BYTES: usize = 20 * 1024 * 1024;
const MAX_TEXT_CHARS: usize = 120_000;

/// Extrai `(nome_do_arquivo, texto)` de cada anexo legível de uma mensagem RFC 5322.
pub fn extract_attachments_text(raw: &[u8]) -> Vec<(String, String)> {
    let Some(msg) = MessageParser::default().parse(raw) else {
        return vec![];
    };
    let mut out = vec![];
    for (i, part) in msg.attachments().enumerate() {
        let mime = part
            .content_type()
            .map(|ct| match &ct.c_subtype {
                Some(sub) => format!("{}/{}", ct.c_type, sub),
                None => ct.c_type.to_string(),
            })
            .unwrap_or_else(|| "application/octet-stream".into())
            .to_ascii_lowercase();
        let filename = part
            .attachment_name()
            .map(|s| s.to_string())
            .unwrap_or_else(|| format!("anexo-{}", i + 1));
        let inline = part.content_id().is_some()
            && part.content_disposition().map(|d| d.c_type == "inline").unwrap_or(true);
        if inline && mime.starts_with("image/") {
            continue;
        }
        let bytes = part.contents();
        if bytes.is_empty() || bytes.len() > MAX_ATTACHMENT_BYTES {
            continue;
        }
        let extracted = extract_file_text(&filename, &mime, bytes);
        let cleaned = normalize_whitespace(&extracted, MAX_TEXT_CHARS);
        out.push((filename, cleaned));
    }
    out
}

/// Extrai texto de um único arquivo a partir de nome, MIME e bytes.
pub fn extract_file_text(filename: &str, mime: &str, bytes: &[u8]) -> String {
    let lower = filename.to_ascii_lowercase();
    let m = mime.to_ascii_lowercase();

    if m == "application/pdf" || lower.ends_with(".pdf") {
        return extract_pdf_text(bytes);
    }
    if lower.ends_with(".docx")
        || lower.ends_with(".xlsx")
        || lower.ends_with(".pptx")
        || lower.ends_with(".odt")
        || lower.ends_with(".ods")
        || lower.ends_with(".odp")
        || m.contains("officedocument")
        || m.contains("opendocument")
    {
        return extract_zip_xml_text(bytes, &lower);
    }
    if m == "text/html" || lower.ends_with(".html") || lower.ends_with(".htm") {
        return html_to_text(&decode_text(bytes));
    }
    if m == "application/rtf" || m == "text/rtf" || lower.ends_with(".rtf") {
        return extract_rtf_text(&decode_text(bytes));
    }
    if is_plain_text(&lower, &m) {
        return decode_text(bytes);
    }
    String::new()
}

fn is_plain_text(lower: &str, mime: &str) -> bool {
    if mime.starts_with("text/")
        || mime.contains("json")
        || mime.contains("xml")
        || mime.contains("csv")
        || mime.contains("yaml")
        || mime.contains("javascript")
        || mime.contains("calendar")
        || mime.contains("vcard")
    {
        return true;
    }
    const EXTS: &[&str] = &[
        ".txt", ".csv", ".tsv", ".md", ".markdown", ".json", ".xml", ".yml", ".yaml",
        ".log", ".ini", ".cfg", ".conf", ".toml", ".sql", ".ics", ".vcf", ".eml",
        ".srt", ".vtt", ".js", ".ts", ".tsx", ".jsx", ".py", ".rs", ".go", ".java",
        ".c", ".cpp", ".h", ".css", ".scss", ".sh",
    ];
    EXTS.iter().any(|ext| lower.ends_with(ext))
}

/// Decodifica UTF-8 ou cai para Latin-1/Windows-1252 (comum em arquivos em português).
fn decode_text(bytes: &[u8]) -> String {
    if let Ok(s) = std::str::from_utf8(bytes) {
        return s.to_string();
    }
    bytes.iter().map(|&b| win1252_char(b)).collect()
}

fn win1252_char(b: u8) -> char {
    match b {
        0x80 => '€', 0x82 => '‚', 0x83 => 'ƒ', 0x84 => '„', 0x85 => '…',
        0x86 => '†', 0x87 => '‡', 0x88 => 'ˆ', 0x89 => '‰', 0x8A => 'Š',
        0x8B => '‹', 0x8C => 'Œ', 0x8E => 'Ž', 0x91 => '‘', 0x92 => '’',
        0x93 => '“', 0x94 => '”', 0x95 => '•', 0x96 => '–', 0x97 => '—',
        0x98 => '˜', 0x99 => '™', 0x9A => 'š', 0x9B => '›', 0x9C => 'œ',
        0x9E => 'ž', 0x9F => 'Ÿ',
        _ => b as char,
    }
}

fn normalize_whitespace(s: &str, max_chars: usize) -> String {
    let mut out = String::with_capacity(s.len().min(max_chars));
    let mut prev_ws = true;
    let mut count = 0usize;
    for ch in s.chars() {
        if ch.is_control() && !ch.is_whitespace() {
            continue;
        }
        if ch.is_whitespace() {
            if !prev_ws && count < max_chars {
                out.push(' ');
                count += 1;
                prev_ws = true;
            }
        } else {
            if count >= max_chars {
                break;
            }
            out.push(ch);
            count += 1;
            prev_ws = false;
        }
    }
    out.trim().to_string()
}

/// Extrai texto de documentos compactados em ZIP/XML (DOCX, XLSX, PPTX, ODT, ODS, ODP).
fn extract_zip_xml_text(bytes: &[u8], lower: &str) -> String {
    let Ok(mut archive) = zip::ZipArchive::new(Cursor::new(bytes)) else {
        return String::new();
    };
    let mut names: Vec<String> = (0..archive.len())
        .filter_map(|i| archive.by_index(i).ok().map(|f| f.name().to_string()))
        .filter(|name| {
            if lower.ends_with(".docx") {
                name == "word/document.xml"
                    || (name.starts_with("word/header") && name.ends_with(".xml"))
                    || (name.starts_with("word/footer") && name.ends_with(".xml"))
            } else if lower.ends_with(".xlsx") {
                name == "xl/sharedStrings.xml"
                    || (name.starts_with("xl/worksheets/sheet") && name.ends_with(".xml"))
            } else if lower.ends_with(".pptx") {
                name.starts_with("ppt/slides/slide") && name.ends_with(".xml")
            } else {
                name == "content.xml"
                    || name == "word/document.xml"
                    || name == "xl/sharedStrings.xml"
                    || (name.starts_with("ppt/slides/slide") && name.ends_with(".xml"))
            }
        })
        .collect();
    names.sort();

    let mut out = String::new();
    for name in names {
        let Ok(entry) = archive.by_name(&name) else { continue };
        let mut xml = String::new();
        if entry.take(4 * 1024 * 1024).read_to_string(&mut xml).is_err() {
            continue;
        }
        let mut reader = Reader::from_str(&xml);
        let mut buf = Vec::new();
        loop {
            match reader.read_event_into(&mut buf) {
                Ok(Event::Text(e)) => {
                    if let Ok(t) = e.unescape() {
                        if !t.trim().is_empty() {
                            if !out.is_empty() {
                                out.push(' ');
                            }
                            out.push_str(&t);
                        }
                    }
                }
                Ok(Event::Eof) | Err(_) => break,
                _ => {}
            }
            buf.clear();
            if out.len() >= MAX_TEXT_CHARS * 2 {
                break;
            }
        }
        if out.len() >= MAX_TEXT_CHARS * 2 {
            break;
        }
    }
    out
}

/// Extrai texto simples de arquivos RTF removendo grupos e palavras de controle.
fn extract_rtf_text(rtf: &str) -> String {
    let mut out = String::new();
    let bytes = rtf.as_bytes();
    let mut i = 0;
    while i < bytes.len() && out.len() < MAX_TEXT_CHARS * 2 {
        match bytes[i] {
            b'{' | b'}' => i += 1,
            b'\\' => {
                i += 1;
                if i >= bytes.len() {
                    break;
                }
                if bytes[i] == b'\'' && i + 2 < bytes.len() {
                    if let Ok(hex) = std::str::from_utf8(&bytes[i + 1..i + 3]) {
                        if let Ok(v) = u8::from_str_radix(hex, 16) {
                            out.push(win1252_char(v));
                        }
                    }
                    i += 3;
                } else if matches!(bytes[i], b'\\' | b'{' | b'}') {
                    out.push(bytes[i] as char);
                    i += 1;
                } else {
                    let start = i;
                    while i < bytes.len() && bytes[i].is_ascii_alphabetic() {
                        i += 1;
                    }
                    let word = &rtf[start..i];
                    if i < bytes.len() && (bytes[i] == b'-' || bytes[i].is_ascii_digit()) {
                        i += 1;
                        while i < bytes.len() && bytes[i].is_ascii_digit() {
                            i += 1;
                        }
                    }
                    if i < bytes.len() && bytes[i] == b' ' {
                        i += 1;
                    }
                    if matches!(word, "par" | "line" | "tab") {
                        out.push(' ');
                    }
                }
            }
            b'\r' | b'\n' => i += 1,
            c => {
                out.push(win1252_char(c));
                i += 1;
            }
        }
    }
    out
}

/// Extrator leve e nativo de texto de PDF (suporta streams comprimidos FlateDecode e texto literal/hex).
pub fn extract_pdf_text(bytes: &[u8]) -> String {
    let mut out = String::new();
    let mut pos = 0;
    let stream_kw = b"stream";
    let endstream_kw = b"endstream";

    while pos < bytes.len() && out.len() < MAX_TEXT_CHARS * 2 {
        let Some(rel) = find_subslice(&bytes[pos..], stream_kw) else {
            break;
        };
        let kw_pos = pos + rel;
        // Garante que não é "endstream"
        if kw_pos >= 3 && &bytes[kw_pos - 3..kw_pos] == b"end" {
            pos = kw_pos + stream_kw.len();
            continue;
        }
        let mut data_start = kw_pos + stream_kw.len();
        if data_start < bytes.len() && bytes[data_start] == b'\r' {
            data_start += 1;
        }
        if data_start < bytes.len() && bytes[data_start] == b'\n' {
            data_start += 1;
        }
        let Some(end_rel) = find_subslice(&bytes[data_start..], endstream_kw) else {
            break;
        };
        let data_end = data_start + end_rel;
        let dict_start = kw_pos.saturating_sub(512);
        let dict = &bytes[dict_start..kw_pos];
        let stream = &bytes[data_start..data_end];

        // Ignora streams de imagem (DCTDecode/JPXDecode/CCITTFaxDecode)
        let is_image = find_subslice(dict, b"/Image").is_some()
            || find_subslice(dict, b"/DCTDecode").is_some()
            || find_subslice(dict, b"/JPXDecode").is_some();

        if !is_image && !stream.is_empty() && stream.len() <= 8 * 1024 * 1024 {
            let is_flate = find_subslice(dict, b"/FlateDecode").is_some()
                || (stream.len() >= 2 && stream[0] == 0x78 && matches!(stream[1], 0x01 | 0x5E | 0x9C | 0xDA));
            let decoded_buf;
            let content: &[u8] = if is_flate {
                let dec = ZlibDecoder::new(stream);
                let mut buf = Vec::new();
                if dec.take(4 * 1024 * 1024).read_to_end(&mut buf).is_ok() && !buf.is_empty() {
                    decoded_buf = buf;
                    &decoded_buf
                } else {
                    stream
                }
            } else {
                stream
            };
            extract_pdf_operators(content, &mut out);
        }
        pos = data_end + endstream_kw.len();
    }

    // Fallback: se o PDF não tinha streams padrão, tenta extrair diretamente do corpo
    if out.is_empty() && bytes.len() <= 2 * 1024 * 1024 {
        extract_pdf_operators(bytes, &mut out);
    }
    out
}

fn find_subslice(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    if needle.is_empty() || needle.len() > haystack.len() {
        return None;
    }
    haystack.windows(needle.len()).position(|w| w == needle)
}

/// Extrai strings de texto dos operadores PDF (`Tj`, `TJ`, `'`, `"`).
fn extract_pdf_operators(data: &[u8], out: &mut String) {
    let mut i = 0;
    let n = data.len();
    let mut pending_strings: Vec<String> = Vec::new();

    while i < n && out.len() < MAX_TEXT_CHARS * 2 {
        match data[i] {
            b'(' => {
                let (s, next) = parse_pdf_literal(data, i);
                if !s.is_empty() {
                    pending_strings.push(s);
                }
                i = next;
            }
            b'<' if i + 1 < n && data[i + 1] != b'<' => {
                let (s, next) = parse_pdf_hex(data, i);
                if !s.is_empty() {
                    pending_strings.push(s);
                }
                i = next;
            }
            b'[' => {
                i += 1;
                let mut arr = String::new();
                while i < n && data[i] != b']' {
                    if data[i] == b'(' {
                        let (s, next) = parse_pdf_literal(data, i);
                        arr.push_str(&s);
                        i = next;
                    } else if data[i] == b'<' && i + 1 < n && data[i + 1] != b'<' {
                        let (s, next) = parse_pdf_hex(data, i);
                        arr.push_str(&s);
                        i = next;
                    } else if data[i] == b'-' {
                        // Ajuste de kerning negativo grande em TJ representa espaço entre palavras
                        let start = i;
                        i += 1;
                        while i < n && (data[i].is_ascii_digit() || data[i] == b'.') {
                            i += 1;
                        }
                        if let Ok(num) = std::str::from_utf8(&data[start..i]).unwrap_or("").parse::<f32>() {
                            if num < -120.0 && !arr.ends_with(' ') {
                                arr.push(' ');
                            }
                        }
                    } else {
                        i += 1;
                    }
                }
                if i < n && data[i] == b']' {
                    i += 1;
                }
                if !arr.trim().is_empty() {
                    pending_strings.push(arr);
                }
            }
            b'T' if i + 1 < n && (data[i + 1] == b'j' || data[i + 1] == b'J') => {
                if !pending_strings.is_empty() {
                    for s in pending_strings.drain(..) {
                        if !out.is_empty() && !out.ends_with(' ') {
                            out.push(' ');
                        }
                        out.push_str(&s);
                    }
                }
                i += 2;
            }
            b'\'' | b'"' => {
                if !pending_strings.is_empty() {
                    for s in pending_strings.drain(..) {
                        if !out.is_empty() && !out.ends_with(' ') {
                            out.push(' ');
                        }
                        out.push_str(&s);
                    }
                }
                i += 1;
            }
            b'E' if i + 1 < n && data[i + 1] == b'T' => {
                pending_strings.clear();
                i += 2;
            }
            _ => i += 1,
        }
    }
}

fn parse_pdf_literal(data: &[u8], start: usize) -> (String, usize) {
    let mut i = start + 1;
    let n = data.len();
    let mut depth = 1i32;
    let mut raw = Vec::new();
    while i < n && depth > 0 {
        let b = data[i];
        if b == b'\\' && i + 1 < n {
            i += 1;
            match data[i] {
                b'n' => { raw.push(b'\n'); i += 1; }
                b'r' => { raw.push(b'\r'); i += 1; }
                b't' => { raw.push(b'\t'); i += 1; }
                b'b' => { raw.push(0x08); i += 1; }
                b'f' => { raw.push(0x0C); i += 1; }
                b'(' | b')' | b'\\' => { raw.push(data[i]); i += 1; }
                b'\r' => {
                    i += 1;
                    if i < n && data[i] == b'\n' { i += 1; }
                }
                b'\n' => { i += 1; }
                d if (b'0'..=b'7').contains(&d) => {
                    let mut val = (d - b'0') as u32;
                    i += 1;
                    for _ in 0..2 {
                        if i < n && (b'0'..=b'7').contains(&data[i]) {
                            val = val * 8 + (data[i] - b'0') as u32;
                            i += 1;
                        } else {
                            break;
                        }
                    }
                    raw.push((val & 0xFF) as u8);
                }
                other => { raw.push(other); i += 1; }
            }
        } else if b == b'(' {
            depth += 1;
            raw.push(b);
            i += 1;
        } else if b == b')' {
            depth -= 1;
            if depth > 0 {
                raw.push(b);
            }
            i += 1;
        } else {
            raw.push(b);
            i += 1;
        }
    }
    (decode_pdf_bytes(&raw), i)
}

fn parse_pdf_hex(data: &[u8], start: usize) -> (String, usize) {
    let mut i = start + 1;
    let n = data.len();
    let mut hex = Vec::new();
    while i < n && data[i] != b'>' {
        if data[i].is_ascii_hexdigit() {
            hex.push(data[i]);
        }
        i += 1;
    }
    if i < n && data[i] == b'>' {
        i += 1;
    }
    if hex.len() < 2 {
        return (String::new(), i);
    }
    if hex.len() % 2 == 1 {
        hex.push(b'0');
    }
    let mut raw = Vec::with_capacity(hex.len() / 2);
    for pair in hex.chunks_exact(2) {
        if let Ok(s) = std::str::from_utf8(pair) {
            if let Ok(v) = u8::from_str_radix(s, 16) {
                raw.push(v);
            }
        }
    }
    (decode_pdf_bytes(&raw), i)
}

fn decode_pdf_bytes(raw: &[u8]) -> String {
    if raw.len() >= 2 && raw[0] == 0xFE && raw[1] == 0xFF {
        let u16s: Vec<u16> = raw[2..]
            .chunks_exact(2)
            .map(|c| u16::from_be_bytes([c[0], c[1]]))
            .collect();
        return String::from_utf16_lossy(&u16s);
    }
    // Evita ruído binário (glifo sem mapa CMap)
    let printable = raw
        .iter()
        .filter(|&&b| b >= 0x20 || b == b'\t' || b == b'\n' || b == b'\r')
        .count();
    if raw.is_empty() || printable * 100 / raw.len() < 70 {
        return String::new();
    }
    decode_text(raw)
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::write::ZlibEncoder;
    use flate2::Compression;
    use std::io::Write;

    #[test]
    fn extracts_plain_text_and_csv() {
        let txt = extract_file_text("nota.txt", "text/plain", "Contrato de patrocínio cultural 2026".as_bytes());
        assert!(txt.contains("patrocínio"));
        let csv = extract_file_text("planilha.csv", "text/csv", b"item;valor\nLuz Nivan;253,19");
        assert!(csv.contains("Luz Nivan"));
    }

    #[test]
    fn extracts_docx_xml_text() {
        let mut cursor = Cursor::new(Vec::new());
        {
            let mut z = zip::ZipWriter::new(&mut cursor);
            let opts = zip::write::SimpleFileOptions::default();
            z.start_file("word/document.xml", opts).unwrap();
            z.write_all(br#"<w:document><w:body><w:p><w:r><w:t>Prestacao de contas Lei Rouanet</w:t></w:r></w:p></w:body></w:document>"#).unwrap();
            z.finish().unwrap();
        }
        let text = extract_file_text("relatorio.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", &cursor.into_inner());
        assert!(text.contains("Lei Rouanet"));
    }

    #[test]
    fn extracts_flate_pdf_text() {
        let stream_body = b"BT /F1 12 Tf (Conta de Luz Nivan 253,19) Tj [(Pagamento ) -200 (Aprovado)] TJ ET";
        let mut enc = ZlibEncoder::new(Vec::new(), Compression::default());
        enc.write_all(stream_body).unwrap();
        let compressed = enc.finish().unwrap();
        let mut pdf = Vec::new();
        pdf.extend_from_slice(b"%PDF-1.4\n1 0 obj\n<< /Filter /FlateDecode >>\nstream\n");
        pdf.extend_from_slice(&compressed);
        pdf.extend_from_slice(b"\nendstream\nendobj\n");
        let text = extract_file_text("conta.pdf", "application/pdf", &pdf);
        assert!(text.contains("Conta de Luz Nivan 253,19"));
        assert!(text.contains("Pagamento Aprovado"));
    }
}
