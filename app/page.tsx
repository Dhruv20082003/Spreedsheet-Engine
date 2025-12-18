import Spreadsheet from "@/components/spreadsheet"

export default function Home() {
  return (
    <main className="min-h-screen p-8 bg-background">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-3xl font-bold mb-6">Simple Spreadsheet</h1>
        <Spreadsheet />
      </div>
    </main>
  )
}
