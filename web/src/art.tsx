/** Drawings of the vocabulary travel with the topics (content/art). Here only the interface icons live. */
export function Thing({ pic = '', className = '' }: { pic?: string; className?: string }) {
  if (/^\d+$/.test(pic)) return <span aria-hidden="true" className={`grid place-items-center font-title text-[2.6rem] leading-none ${className}`}>{pic}</span>
  return <span aria-hidden="true" className={`block [&>svg]:size-full ${className}`} dangerouslySetInnerHTML={{ __html: pic }} />
}

const P: Record<string, string> = {
  back: '<path d="M15 5l-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  book: '<path d="M12 7c-2-1.600-5-2-9-2v13c4 0 7 .4 9 2 2-1.600 5-2 9-2V5c-4 0-7 .4-9 2zM12 7v13"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/>',
  mute: '<path d="M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5"/>',
  play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', stop: '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M4 4l16 16M9.500 5.300A10 10 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3 3.600M6 7.300A17 17 0 0 0 2 12s4 7 10 7a10 10 0 0 0 4-.8M10 10a3 3 0 0 0 4 4"/>',
  ok: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', next: '<path d="M6 5l9 7-9 7zM18 5v14" fill="currentColor"/>', prev: '<path d="M18 5l-9 7 9 7zM6 5v14" fill="currentColor"/>',
  go: '<path d="M9 5l7 7-7 7"/>', ear: '<path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z"/>', tone: '<path d="M3 15c3 5 6 5 9-1s5-8 9-9"/>',
}
export const Icon = ({ n, s = 24 }: { n: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0" dangerouslySetInnerHTML={{ __html: P[n]! }} />
