import { assertReferencePage } from '@/lib/design/reference-page'

export default function DesignPage() {
  assertReferencePage()

  return (
    <main className="p-6">
      <h1>Reference</h1>
    </main>
  )
}
