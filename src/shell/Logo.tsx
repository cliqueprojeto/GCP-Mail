/** Ícone do GCP-Mail (mesmo desenho de public/icon.svg). */
export function Logo({ size = 36 }: { size?: number }) {
  return <img src="/icon.svg" width={size} height={size} alt="" className="logo" draggable={false} />;
}
