import './globals.css'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Story Video Generator',
  description: 'Generate videos from stories with AI-powered narration and visuals',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
