export function parseCsvText(text: string) {
  const normalizedText = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let currentRow: string[] = []
  let currentField = ''
  let inQuotes = false

  for (let index = 0; index < normalizedText.length; index += 1) {
    const character = normalizedText[index]

    if (inQuotes) {
      if (character === '"') {
        if (normalizedText[index + 1] === '"') {
          currentField += '"'
          index += 1
        } else {
          inQuotes = false
        }
      } else {
        currentField += character
      }

      continue
    }

    if (character === '"') {
      inQuotes = true
      continue
    }

    if (character === ',') {
      currentRow.push(currentField)
      currentField = ''
      continue
    }

    if (character === '\n' || character === '\r') {
      if (character === '\r' && normalizedText[index + 1] === '\n') {
        index += 1
      }

      currentRow.push(currentField)
      rows.push(currentRow)
      currentField = ''
      currentRow = []
      continue
    }

    currentField += character
  }

  currentRow.push(currentField)
  rows.push(currentRow)

  const nonEmptyRows = rows.filter((row) => row.some((cell) => cell.trim().length > 0))

  if (nonEmptyRows.length === 0) {
    return { headers: [] as string[], rows: [] as string[][] }
  }

  const [headers, ...dataRows] = nonEmptyRows

  return {
    headers: headers.map((header) => header.trim()),
    rows: dataRows,
  }
}