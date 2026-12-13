import { useRef, useState } from 'react'
import { FileUp, Download } from 'lucide-react'
import { fontName } from './fontCatalog'
import { isIncluded } from './fontFiles'
import { fileLimit, readProject, type Project } from './project'

export function ProjectFiles({ open, save }: { open: (p: Project) => void; save: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [file, setFile] = useState<Project>()
  const last = useRef(0)
  async function select(f?: File) {
    if (!f) return
    const job = ++last.current
    setFile(undefined)
    setError('')
    try {
      if (f.size > fileLimit) throw Error('Choose an Ambiform JSON file under 128 KB.')
      const p = readProject(await f.text())
      if (last.current === job) setFile(p)
    } catch (e) {
      if (last.current === job) setError(e instanceof Error ? e.message : 'Could not read the file.')
    }
  }
  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        select(e.dataTransfer.files[0])
      }}
    >
      <p>Open a saved design or drop its JSON file here. You can undo the import.</p>
      <input
        type="file"
        hidden
        ref={input}
        accept=".json,application/json"
        aria-label="Project file"
        onChange={(e) => {
          select(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <button className="secondary filePick" onClick={() => input.current?.click()}>
        <FileUp size={18} />
        {file ? 'Choose another file' : 'Choose JSON file'}
      </button>
      {error && (
        <p role="alert" className="warning">
          {error}
        </p>
      )}
      {file && (
        <div className="projectPreview">
          <h3>{file.name}</h3>
          <p>
            {file.design.front} / {file.design.side} · {fontName(file.design.font)} ·{' '}
            {file.design.height} mm
          </p>
          {!isIncluded(file.design.font) && (
            <p>This font needs internet access unless it is cached on this device.</p>
          )}
          <button className="primary" onClick={() => open(file)}>
            Open project
          </button>
        </div>
      )}
      <hr className="projectRule" />
      <button className="secondary" onClick={save}>
        <Download size={16} />
        Save current project as JSON
      </button>
    </div>
  )
}
