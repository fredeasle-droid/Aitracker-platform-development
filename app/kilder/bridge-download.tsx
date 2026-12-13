'use client'

export function BridgeDownload() {
  return (
    <a
      href="/api/bethero/userscript"
      download
      onClick={(event) => {
        event.currentTarget.href = `/api/bethero/userscript?origin=${encodeURIComponent(window.location.origin)}`
      }}
      className="flex items-center justify-center rounded-xl bg-[#1769ff] px-4 py-3 text-center font-semibold text-white transition hover:bg-[#2f7bff]"
    >
      Hent automatisk Bet Hero-bridge
    </a>
  )
}
