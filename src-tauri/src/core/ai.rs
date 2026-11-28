//! Chamadas de IA (OpenAI-compatível, Anthropic, Gemini, Ollama).
use serde_json::{json, Value};

use super::http::{check_url, client};
use super::types::{AiProfile, ChatMessage};

fn default_base(provider: &str) -> &'static str {
    match provider {
        "openai" => "https://api.openai.com/v1",
        "anthropic" => "https://api.anthropic.com",
        "gemini" => "https://generativelanguage.googleapis.com",
        "openrouter" => "https://openrouter.ai/api/v1",
        "groq" => "https://api.groq.com/openai/v1",
        "ollama" => "http://localhost:11434/v1",
        _ => "",
    }
}

fn err_text(status: u16, body: &str) -> String {
    let v: Value = serde_json::from_str(body).unwrap_or(Value::Null);
    let msg = v.pointer("/error/message").and_then(|m| m.as_str()).or_else(|| v.get("error").and_then(|e| e.as_str())).or_else(|| v.get("message").and_then(|m| m.as_str())).unwrap_or(body);
    let hint = match status {
        401 | 403 => "Chave de API inválida ou sem permissão. ",
        404 => "Modelo ou endereço não encontrado. ",
        429 => "Limite de uso atingido. ",
        _ => "",
    };
    format!("{hint}HTTP {status}: {}", msg.chars().take(400).collect::<String>())
}

pub async fn chat(profile: &AiProfile, key: Option<String>, messages: &[ChatMessage]) -> Result<String, String> {
    let base = if profile.base_url.trim().is_empty() { default_base(&profile.provider).to_string() } else { profile.base_url.trim().trim_end_matches('/').to_string() };
    if base.is_empty() {
        return Err("Informe o endereço base da API".into());
    }
    check_url(&base, true)?;
    let key = key.filter(|k| !k.trim().is_empty());
    if key.is_none() && profile.provider != "ollama" && !base.contains("localhost") && !base.contains("127.0.0.1") {
        return Err("Chave de API não configurada para este perfil".into());
    }
    let temperature = profile.temperature.unwrap_or(0.4);
    let http = client(120)?;
    match profile.provider.as_str() {
        "anthropic" => {
            let system: String = messages.iter().filter(|m| m.role == "system").map(|m| m.content.clone()).collect::<Vec<_>>().join("\n\n");
            let msgs: Vec<Value> = messages.iter().filter(|m| m.role != "system").map(|m| json!({"role": m.role, "content": m.content})).collect();
            let mut body = json!({"model": profile.model, "max_tokens": 2048, "messages": msgs, "temperature": temperature});
            if !system.is_empty() {
                body["system"] = json!(system);
            }
            let resp = http
                .post(format!("{base}/v1/messages"))
                .header("x-api-key", key.unwrap_or_default())
                .header("anthropic-version", "2023-06-01")
                .json(&body)
                .send()
                .await
                .map_err(|e| e.to_string())?;
            let status = resp.status().as_u16();
            let text = resp.text().await.map_err(|e| e.to_string())?;
            if status >= 400 {
                return Err(err_text(status, &text));
            }
            let v: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
            let out: String = v.get("content").and_then(|c| c.as_array()).map(|a| a.iter().filter_map(|b| b.get("text").and_then(|t| t.as_str())).collect::<Vec<_>>().join("")).unwrap_or_default();
            Ok(out)
        }
        "gemini" => {
            let system: String = messages.iter().filter(|m| m.role == "system").map(|m| m.content.clone()).collect::<Vec<_>>().join("\n\n");
            let contents: Vec<Value> = messages
                .iter()
                .filter(|m| m.role != "system")
                .map(|m| json!({"role": if m.role == "assistant" {"model"} else {"user"}, "parts": [{"text": m.content}]}))
                .collect();
            let mut body = json!({"contents": contents, "generationConfig": {"temperature": temperature}});
            if !system.is_empty() {
                body["systemInstruction"] = json!({"parts": [{"text": system}]});
            }
            let url = format!("{base}/v1beta/models/{}:generateContent", profile.model);
            let resp = http.post(url).header("x-goog-api-key", key.unwrap_or_default()).json(&body).send().await.map_err(|e| e.to_string())?;
            let status = resp.status().as_u16();
            let text = resp.text().await.map_err(|e| e.to_string())?;
            if status >= 400 {
                return Err(err_text(status, &text));
            }
            let v: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
            Ok(v.pointer("/candidates/0/content/parts")
                .and_then(|p| p.as_array())
                .map(|a| a.iter().filter_map(|x| x.get("text").and_then(|t| t.as_str())).collect::<Vec<_>>().join(""))
                .unwrap_or_default())
        }
        _ => {
            let msgs: Vec<Value> = messages.iter().map(|m| json!({"role": m.role, "content": m.content})).collect();
            let body = json!({"model": profile.model, "messages": msgs, "temperature": temperature});
            let mut req = http.post(format!("{base}/chat/completions")).json(&body);
            if let Some(k) = key {
                req = req.bearer_auth(k);
            }
            if profile.provider == "openrouter" {
                req = req.header("HTTP-Referer", "https://gestaoculturalpro.com.br").header("X-Title", "GCP-Mail");
            }
            let resp = req.send().await.map_err(|e| {
                if e.is_connect() && base.contains("localhost") {
                    "Não foi possível conectar ao servidor local (o Ollama está aberto?)".to_string()
                } else {
                    e.to_string()
                }
            })?;
            let status = resp.status().as_u16();
            let text = resp.text().await.map_err(|e| e.to_string())?;
            if status >= 400 {
                return Err(err_text(status, &text));
            }
            let v: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
            Ok(v.pointer("/choices/0/message/content").and_then(|c| c.as_str()).unwrap_or_default().to_string())
        }
    }
}
