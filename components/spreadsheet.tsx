"use client"

import { useState, useCallback } from "react"

// Column labels A-J
const COLUMNS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"]
const ROWS = 10

type CellData = {
  input: string // Raw text typed by user
  computed: string | number // Displayed result
}

type CellMap = Record<string, CellData>

export default function Spreadsheet() {
  // Initialize empty cells
  const [cells, setCells] = useState<CellMap>(() => {
    const initial: CellMap = {}
    for (let row = 1; row <= ROWS; row++) {
      for (const col of COLUMNS) {
        const id = `${col}${row}`
        initial[id] = { input: "", computed: "" }
      }
    }
    return initial
  })

  const [selectedCell, setSelectedCell] = useState<string | null>(null)

  // Parse a formula to extract referenced cell IDs
  // Example: "=A1+B2*C3" → ["A1", "B2", "C3"]
  const extractCellReferences = useCallback((formula: string): string[] => {
    const matches = formula.match(/[A-J][1-9][0-9]?/g)
    return matches ? [...new Set(matches)] : []
  }, [])

  // Build dependency graph: which cells depend on which
  const buildDependencyGraph = useCallback(
    (cells: CellMap) => {
      const dependencies: Record<string, string[]> = {}

      for (const [cellId, cellData] of Object.entries(cells)) {
        if (cellData.input.startsWith("=")) {
          const refs = extractCellReferences(cellData.input)
          dependencies[cellId] = refs
        }
      }

      return dependencies
    },
    [extractCellReferences],
  )

  // Detect circular dependencies using DFS
  const detectCircular = useCallback(
    (
      cellId: string,
      dependencies: Record<string, string[]>,
      visited: Set<string>,
      recursionStack: Set<string>,
    ): boolean => {
      visited.add(cellId)
      recursionStack.add(cellId)

      const deps = dependencies[cellId] || []
      for (const dep of deps) {
        if (!visited.has(dep)) {
          if (detectCircular(dep, dependencies, visited, recursionStack)) {
            return true
          }
        } else if (recursionStack.has(dep)) {
          // Found a circular reference
          return true
        }
      }

      recursionStack.delete(cellId)
      return false
    },
    [],
  )

  // Evaluate a formula by replacing cell references with values
  const evaluateFormula = useCallback(
    (formula: string, cells: CellMap, circular: Set<string>): string | number => {
      try {
        // Remove leading '='
        let expression = formula.slice(1).trim()

        // Replace cell references with their computed values
        const refs = extractCellReferences(formula)
        for (const ref of refs) {
          if (circular.has(ref)) {
            return "#CIRCULAR"
          }

          const refCell = cells[ref]
          if (!refCell) return "#ERROR"

          const value = refCell.computed
          if (typeof value === "string" && (value === "" || isNaN(Number(value)))) {
            return "#ERROR"
          }

          // Replace cell reference with its value
          expression = expression.replace(new RegExp(ref, "g"), String(value))
        }

        // Validate expression contains only numbers, operators, and parentheses
        if (!/^[\d\s+\-*/().]+$/.test(expression)) {
          return "#ERROR"
        }

        // Evaluate the expression
        const result = eval(expression)

        if (typeof result !== "number" || !isFinite(result)) {
          return "#ERROR"
        }

        return Math.round(result * 1000000) / 1000000 // Round to avoid floating point errors
      } catch {
        return "#ERROR"
      }
    },
    [extractCellReferences],
  )

  // Recalculate all cells in the correct order
  const recalculateCells = useCallback(
    (updatedCells: CellMap): CellMap => {
      const newCells = { ...updatedCells }
      const dependencies = buildDependencyGraph(newCells)

      // Detect circular references
      const circular = new Set<string>()
      const visited = new Set<string>()

      for (const cellId of Object.keys(dependencies)) {
        if (!visited.has(cellId)) {
          if (detectCircular(cellId, dependencies, visited, new Set())) {
            circular.add(cellId)
          }
        }
      }

      // Calculate cells in topological order using DFS
      const calculated = new Set<string>()

      const calculate = (cellId: string) => {
        if (calculated.has(cellId)) return

        const cellData = newCells[cellId]
        if (!cellData) return

        // If circular, mark as error
        if (circular.has(cellId)) {
          newCells[cellId] = { ...cellData, computed: "#CIRCULAR" }
          calculated.add(cellId)
          return
        }

        // Calculate dependencies first
        const deps = dependencies[cellId] || []
        for (const dep of deps) {
          if (!calculated.has(dep)) {
            calculate(dep)
          }
        }

        // Now calculate this cell
        if (cellData.input.startsWith("=")) {
          const result = evaluateFormula(cellData.input, newCells, circular)
          newCells[cellId] = { ...cellData, computed: result }
        } else if (cellData.input === "") {
          newCells[cellId] = { ...cellData, computed: "" }
        } else {
          // Plain number or text
          const num = Number(cellData.input)
          newCells[cellId] = {
            ...cellData,
            computed: isNaN(num) ? cellData.input : num,
          }
        }

        calculated.add(cellId)
      }

      // Calculate all cells
      for (const cellId of Object.keys(newCells)) {
        calculate(cellId)
      }

      return newCells
    },
    [buildDependencyGraph, detectCircular, evaluateFormula],
  )

  // Handle cell input change
  const handleCellChange = useCallback(
    (cellId: string, value: string) => {
      setCells((prevCells) => {
        const updatedCells = {
          ...prevCells,
          [cellId]: { input: value, computed: value },
        }
        return recalculateCells(updatedCells)
      })
    },
    [recalculateCells],
  )

  return (
    <div className="space-y-4">
      <div className="border border-border rounded-lg overflow-hidden">
        <div className="grid" style={{ gridTemplateColumns: `60px repeat(${COLUMNS.length}, 100px)` }}>
          {/* Top-left corner cell */}
          <div className="border border-border bg-muted p-2 text-center font-semibold" />

          {/* Column headers */}
          {COLUMNS.map((col) => (
            <div key={col} className="border border-border bg-muted p-2 text-center font-semibold">
              {col}
            </div>
          ))}

          {/* Rows */}
          {Array.from({ length: ROWS }, (_, rowIndex) => {
            const row = rowIndex + 1
            return (
              <div key={row} className="contents">
                {/* Row header */}
                <div className="border border-border bg-muted p-2 text-center font-semibold">{row}</div>

                {/* Cells */}
                {COLUMNS.map((col) => {
                  const cellId = `${col}${row}`
                  const cellData = cells[cellId]

                  return (
                    <div key={cellId} className="relative">
                      <input
                        type="text"
                        value={selectedCell === cellId ? cellData.input : String(cellData.computed)}
                        onChange={(e) => handleCellChange(cellId, e.target.value)}
                        onFocus={() => setSelectedCell(cellId)}
                        onBlur={() => setSelectedCell(null)}
                        className={`w-full border border-border p-2 focus:outline-none focus:ring-2 focus:ring-primary ${
                          selectedCell === cellId ? "bg-primary/5" : ""
                        }`}
                        placeholder=""
                      />
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>

        <div className="p-4 bg-muted/50 text-sm space-y-2">
          <div className="space-y-1">
            <p>
              <strong>Usage:</strong> Click any cell to edit
            </p>
            <p>
              <strong>Formulas:</strong> Start with = (e.g., =A1+B2, =A1*2, =(A1+B1)/3)
            </p>
            <p>
              <strong>Operators:</strong> + - * / and parentheses ()
            </p>
          </div>

          {selectedCell && cells[selectedCell] && (
            <div className="pt-2 border-t border-border">
              <p className="font-semibold">Cell {selectedCell}:</p>
              <p>
                Input: <code className="bg-background px-1 rounded">{cells[selectedCell].input || "(empty)"}</code>
              </p>
              <p>
                Result:{" "}
                <code className="bg-background px-1 rounded">{String(cells[selectedCell].computed) || "(empty)"}</code>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
