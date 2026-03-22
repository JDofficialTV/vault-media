import { useState, useEffect, useCallback, useRef } from 'react'
import { useDropzone } from 'react-dropzone'
import { fetchFiles, uploadFile, deleteFile, subscribeToFiles } from './lib/supabase'

const PURPOSE_EMOJI = {
  Campaign: '🎬', Lookbook: '📖', Editorial: '🖼', 'Product Shoot': '📸',
  'Social Media': '📱', Event: '✨', 'Behind The Scenes': '🎥',
  'Brand Identity': '💠', Soundtrack: '🎵', Other: '📁',
}
const PURPOSES = Object.keys(PURPOSE_EMOJI)
const TYPE_ICON = { video: '▶', photo: '◼', audio: '♪' }

function formatDate(d) {
  if (!d) return ''
  const [y, m, day] = d.split('-')
  return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m-1] + ' ' + +day + ', ' + y
}
function formatSize(kb) {
  if (kb < 1024) return kb + ' KB'
  if (kb < 1024 * 1024) return (kb / 1024).toFixed(1) + ' MB'
  return (kb / 1024 / 1024).toFixed(2) + ' GB'
}
function formatStorageUsed(files) {
  const total = files.reduce((s, f) => s + (f.size_kb || 0), 0)
  return formatSize(total)
}
function storagePct(files) {
  const total = files.reduce((s, f) => s + (f.size_kb || 0), 0)
  return Math.min((total / (1024 * 1024 * 1024)) * 100, 100).toFixed(2)
}

export default function App() {
  const [files, setFiles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [typeFilter, setTypeFilter] = useState('all')
  const [sortBy, setSortBy] = useState('date')
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState('folders')
  const [openFolder, setOpenFolder] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [showModal, setShowModal] = useState(false)
  const [pendingFile, setPendingFile] = useState(null)
  const [form, setForm] = useState({ name: '', purpose: '', date: '' })
  const [notification, setNotification] = useState(null)
  const channelRef = useRef(null)

  const loadFiles = useCallback(async () => {
    try {
      const data = await fetchFiles()
      setFiles(data)
    } catch (e) {
      setError('Could not connect to database. Check your Supabase credentials.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadFiles()
    channelRef.current = subscribeToFiles(() => loadFiles())
    return () => { channelRef.current?.unsubscribe() }
  }, [loadFiles])

  function notify(msg, type = 'success') {
    setNotification({ msg, type })
    setTimeout(() => setNotification(null), 3000)
  }

  const onDrop = useCallback((accepted) => {
    if (!accepted.length) return
    const f = accepted[0]
    const ext = f.name.split('.').pop()
    setForm({ name: f.name.replace(/\.[^.]+$/, ''), purpose: '', date: new Date().toISOString().slice(0, 10) })
    setPendingFile(f)
    setShowModal(true)
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop, noClick: true, accept: { 'video/*': [], 'audio/*': [], 'image/*': [] }
  })

  async function handleUpload() {
    if (!form.name || !form.purpose || !form.date) { notify('Fill in all fields', 'error'); return }
    setUploading(true)
    setShowModal(false)
    try {
      let prog = 0
      const interval = setInterval(() => { prog = Math.min(prog + 8, 90); setUploadProgress(prog) }, 200)
      await uploadFile({ file: pendingFile, name: form.name, purpose: form.purpose, date: form.date })
      clearInterval(interval)
      setUploadProgress(100)
      setTimeout(() => setUploadProgress(0), 600)
      notify('File uploaded successfully')
    } catch (e) {
      notify('Upload failed: ' + e.message, 'error')
      setUploadProgress(0)
    } finally {
      setUploading(false)
      setPendingFile(null)
    }
  }

  async function handleDelete(file) {
    if (!confirm('Delete "' + file.name + '"?')) return
    try {
      await deleteFile(file)
      notify('File deleted')
    } catch (e) {
      notify('Delete failed', 'error')
    }
  }

  function getFiltered(source) {
    return (source || files)
      .filter(f => (typeFilter === 'all' || f.type === typeFilter) &&
        (!search || f.name.toLowerCase().includes(search.toLowerCase()) ||
          f.purpose.toLowerCase().includes(search.toLowerCase())))
      .sort((a, b) => {
        if (sortBy === 'date') return b.date.localeCompare(a.date)
        if (sortBy === 'name') return a.name.localeCompare(b.name)
        return a.purpose.localeCompare(b.purpose)
      })
  }

  const filtered = getFiltered()
  const counts = {
    all: files.length,
    video: files.filter(f => f.type === 'video').length,
    photo: files.filter(f => f.type === 'photo').length,
    audio: files.filter(f => f.type === 'audio').length,
  }

  return (
    <div style={S.app} {...getRootProps()}>
      <input {...getInputProps()} />

      {isDragActive && (
        <div style={S.dropOverlay}>
          <div style={S.dropOverlayInner}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>↑</div>
            <div style={{ fontSize: 20, fontWeight: 500 }}>Drop to upload</div>
          </div>
        </div>
      )}

      {notification && (
        <div style={{ ...S.notification, background: notification.type === 'error' ? '#1a1a18' : '#fff', color: notification.type === 'error' ? '#fff' : '#1a1a18', border: '1px solid ' + (notification.type === 'error' ? '#333' : '#ddd') }}>
          {notification.msg}
        </div>
      )}

      {uploadProgress > 0 && (
        <div style={S.progressBar}>
          <div style={{ ...S.progressFill, width: uploadProgress + '%' }} />
        </div>
      )}

      {/* TOPBAR */}
      <header style={S.topbar}>
        <div style={S.logo}>VAULT <span style={S.logoSub}>/ Brand Media</span></div>
        <div style={S.topbarRight}>
          <div style={S.searchWrap}>
            <svg style={S.searchIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input style={S.searchInput} placeholder="Search files, folders…" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          {['all','video','photo','audio'].map(t => (
            <button key={t} style={{ ...S.filterBtn, ...(typeFilter === t ? S.filterBtnActive : {}) }} onClick={() => setTypeFilter(t)}>
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
          <button style={S.uploadBtn} onClick={() => { setPendingFile(null); setForm({ name: '', purpose: '', date: new Date().toISOString().slice(0, 10) }); setShowModal(true) }} disabled={uploading}>
            {uploading ? 'Uploading…' : '+ Upload'}
          </button>
        </div>
      </header>

      <div style={S.main}>
        {/* SIDEBAR */}
        <aside style={S.sidebar}>
          <div style={S.sideSection}>
            <div style={S.sideLabel}>Browse</div>
            {[['all','All Files'], ['video','Videos'], ['photo','Photos'], ['audio','Audio']].map(([t, label]) => (
              <div key={t} style={{ ...S.sideItem, ...(typeFilter === t && tab !== 'folders' ? S.sideItemActive : openFolder === null && typeFilter === 'all' && t === 'all' ? {} : {}) }}
                onClick={() => { setTypeFilter(t); setOpenFolder(null); setTab(t === 'all' ? 'folders' : 'files') }}>
                <span style={S.sideItemText}>{label}</span>
                <span style={S.sideCount}>{counts[t]}</span>
              </div>
            ))}
          </div>
          <div style={S.sideSection}>
            <div style={S.sideLabel}>Sort By</div>
            {[['date','By Date'], ['name','By Name'], ['purpose','By Purpose']].map(([s, label]) => (
              <div key={s} style={{ ...S.sideItem, ...(sortBy === s ? S.sideItemActive : {}) }} onClick={() => setSortBy(s)}>
                <span style={S.sideItemText}>{label}</span>
              </div>
            ))}
          </div>
          <div style={S.sideSection}>
            <div style={S.sideLabel}>Storage</div>
            <div style={S.storageBlock}>
              <div style={S.storageMeta}>
                <span>{formatStorageUsed(files)}</span>
                <span>1 TB</span>
              </div>
              <div style={S.storageBarBg}>
                <div style={{ ...S.storageBarFill, width: storagePct(files) + '%' }} />
              </div>
            </div>
          </div>
        </aside>

        {/* CONTENT */}
        <main style={S.content}>
          {loading ? (
            <div style={S.centered}>Loading your media vault…</div>
          ) : error ? (
            <div style={S.errorBox}>{error}</div>
          ) : openFolder ? (
            <FolderDetail
              folder={openFolder}
              files={getFiltered(files.filter(f => f.purpose === openFolder))}
              onBack={() => setOpenFolder(null)}
              onDelete={handleDelete}
              formatDate={formatDate}
              formatSize={formatSize}
            />
          ) : (
            <>
              {/* STATS */}
              <div style={S.statsRow}>
                {[['Total Files', files.length, 'Across all folders'], ['Videos', counts.video, 'Campaigns & lookbooks'], ['Photos', counts.photo, 'Editorials & product'], ['Audio', counts.audio, 'Brand & soundtrack']].map(([label, val, sub]) => (
                  <div key={label} style={S.statCard}>
                    <div style={S.statLabel}>{label}</div>
                    <div style={S.statValue}>{val}</div>
                    <div style={S.statSub}>{sub}</div>
                  </div>
                ))}
              </div>

              {/* TABS */}
              <div style={S.tabs}>
                {['folders','files'].map(t => (
                  <div key={t} style={{ ...S.tab, ...(tab === t ? S.tabActive : {}) }} onClick={() => setTab(t)}>
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </div>
                ))}
              </div>

              {tab === 'folders' ? (
                <FoldersView files={filtered} onOpen={setOpenFolder} formatDate={formatDate} />
              ) : (
                <FilesTable files={filtered} onDelete={handleDelete} formatDate={formatDate} formatSize={formatSize} />
              )}
            </>
          )}
        </main>
      </div>

      {/* UPLOAD MODAL */}
      {showModal && (
        <div style={S.modalOverlay} onClick={e => { if (e.target === e.currentTarget) setShowModal(false) }}>
          <div style={S.modal}>
            <div style={S.modalTitle}>Upload File</div>
            {!pendingFile && (
              <label style={S.dropZone}>
                <input type="file" accept="video/*,audio/*,image/*" style={{ display: 'none' }}
                  onChange={e => { const f = e.target.files[0]; if (f) { setPendingFile(f); setForm(prev => ({ ...prev, name: f.name.replace(/\.[^.]+$/, '') })) } }} />
                <div style={{ fontSize: 32, marginBottom: 8 }}>↑</div>
                <div>Click to browse or drag a file</div>
                <div style={{ fontSize: 11, color: '#888', marginTop: 4 }}>Video · Photo · Audio</div>
              </label>
            )}
            {pendingFile && <div style={S.selectedFile}>Selected: {pendingFile.name}</div>}
            <div style={S.field}>
              <label style={S.fieldLabel}>File Name</label>
              <input style={S.fieldInput} value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. SS25 Campaign Hero" />
            </div>
            <div style={S.field}>
              <label style={S.fieldLabel}>Purpose</label>
              <select style={S.fieldInput} value={form.purpose} onChange={e => setForm(p => ({ ...p, purpose: e.target.value }))}>
                <option value="">Select purpose…</option>
                {PURPOSES.map(p => <option key={p}>{p}</option>)}
              </select>
            </div>
            <div style={S.field}>
              <label style={S.fieldLabel}>Date</label>
              <input type="date" style={S.fieldInput} value={form.date} onChange={e => setForm(p => ({ ...p, date: e.target.value }))} />
            </div>
            <div style={S.modalActions}>
              <button style={S.btnCancel} onClick={() => setShowModal(false)}>Cancel</button>
              <button style={S.btnSave} onClick={handleUpload} disabled={!pendingFile}>Save & Upload</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function FoldersView({ files, onOpen, formatDate }) {
  const grouped = {}
  files.forEach(f => { const k = f.purpose || 'Other'; (grouped[k] = grouped[k] || []).push(f) })
  if (!Object.keys(grouped).length) return <EmptyState />
  return (
    <div style={S.foldersGrid}>
      {Object.entries(grouped).map(([purpose, items]) => {
        const types = [...new Set(items.map(i => i.type))]
        const dom = types.length === 1 ? types[0] : 'mixed'
        return (
          <div key={purpose} style={S.folderCard} onClick={() => onOpen(purpose)}
            onMouseEnter={e => { e.currentTarget.style.borderColor = '#000'; e.currentTarget.style.transform = 'translateY(-2px)' }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = '#e5e5e5'; e.currentTarget.style.transform = 'none' }}>
            <div style={S.folderThumb}>{PURPOSE_EMOJI[purpose] || '📁'}</div>
            <span style={{ ...S.folderBadge, ...{ video: S.badgeV, photo: S.badgeP, audio: S.badgeA, mixed: S.badgeM }[dom] }}>
              {dom.charAt(0).toUpperCase() + dom.slice(1)}
            </span>
            <div style={S.folderName}>{purpose}</div>
            <div style={S.folderMeta}>{items.length} file{items.length !== 1 ? 's' : ''} · {formatDate(items[0].date)}</div>
          </div>
        )
      })}
    </div>
  )
}

function FolderDetail({ folder, files, onBack, onDelete, formatDate, formatSize }) {
  return (
    <div>
      <button style={S.backBtn} onClick={onBack}>← Back to folders</button>
      <div style={S.folderDetailHeader}>
        <div style={S.folderDetailIcon}>{PURPOSE_EMOJI[folder] || '📁'}</div>
        <div>
          <div style={{ fontSize: 22, fontWeight: 600, color: '#1a1a18' }}>{folder}</div>
          <div style={{ fontSize: 12, color: '#888', marginTop: 2 }}>{files.length} file{files.length !== 1 ? 's' : ''}</div>
        </div>
      </div>
      <FilesTable files={files} onDelete={onDelete} formatDate={formatDate} formatSize={formatSize} />
    </div>
  )
}

function FilesTable({ files, onDelete, formatDate, formatSize }) {
  if (!files.length) return <EmptyState />
  return (
    <div style={S.tableWrap}>
      <table style={S.table}>
        <thead>
          <tr>{['Name','Type','Purpose','Date','Size',''].map(h => <th key={h} style={S.th}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {files.map(f => (
            <tr key={f.id} style={S.tr}
              onMouseEnter={e => e.currentTarget.style.background = '#fafafa'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
              <td style={S.td}>
                <div style={S.fileNameCell}>
                  <div style={{ ...S.fileIcon, background: f.type === 'video' ? '#f0f0f0' : f.type === 'photo' ? '#f0f0f0' : '#f0f0f0' }}>
                    {TYPE_ICON[f.type]}
                  </div>
                  <a href={f.public_url} target="_blank" rel="noopener noreferrer" style={S.fileLink}>{f.name}</a>
                </div>
              </td>
              <td style={{ ...S.td, color: '#888', textTransform: 'capitalize' }}>{f.type}</td>
              <td style={S.td}><span style={S.purposeTag}>{f.purpose}</span></td>
              <td style={{ ...S.td, color: '#888' }}>{formatDate(f.date)}</td>
              <td style={{ ...S.td, color: '#888' }}>{formatSize(f.size_kb)}</td>
              <td style={S.td}>
                <button style={S.deleteBtn} onClick={() => onDelete(f)}>×</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function EmptyState() {
  return (
    <div style={S.emptyState}>
      <div style={{ fontSize: 36, marginBottom: 12 }}>◻</div>
      <div>No files yet. Upload your first file to get started.</div>
    </div>
  )
}

/* ─── STYLES ─── pure black & white fashion aesthetic */
const S = {
  app: { minHeight: '100vh', background: '#f5f5f3', fontFamily: "'DM Sans', 'Helvetica Neue', Arial, sans-serif", position: 'relative' },
  dropOverlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  dropOverlayInner: { color: '#fff', textAlign: 'center', letterSpacing: '0.05em' },
  notification: { position: 'fixed', top: 20, right: 20, zIndex: 300, padding: '10px 20px', borderRadius: 8, fontSize: 13, fontWeight: 500, boxShadow: '0 4px 24px rgba(0,0,0,0.12)' },
  progressBar: { position: 'fixed', top: 0, left: 0, right: 0, height: 2, zIndex: 300, background: '#eee' },
  progressFill: { height: '100%', background: '#1a1a18', transition: 'width 0.2s' },

  topbar: { background: '#fff', borderBottom: '1px solid #e5e5e5', padding: '0 2rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 60, position: 'sticky', top: 0, zIndex: 10, gap: 12 },
  logo: { fontSize: 16, fontWeight: 700, letterSpacing: '0.18em', color: '#1a1a18', textTransform: 'uppercase', flexShrink: 0 },
  logoSub: { color: '#aaa', fontWeight: 400, letterSpacing: '0.06em' },
  topbarRight: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' },

  searchWrap: { position: 'relative' },
  searchIcon: { position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', width: 14, height: 14, pointerEvents: 'none', color: '#aaa' },
  searchInput: { background: '#f5f5f3', border: '1px solid #e5e5e5', borderRadius: 8, padding: '7px 12px 7px 32px', fontSize: 13, color: '#1a1a18', width: 200, outline: 'none', fontFamily: 'inherit' },
  filterBtn: { background: 'transparent', border: '1px solid #e5e5e5', borderRadius: 8, padding: '7px 13px', fontSize: 13, color: '#888', cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s' },
  filterBtnActive: { background: '#1a1a18', color: '#fff', borderColor: '#1a1a18' },
  uploadBtn: { background: '#1a1a18', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 18px', fontSize: 13, fontWeight: 600, cursor: 'pointer', letterSpacing: '0.04em', fontFamily: 'inherit' },

  main: { display: 'flex', height: 'calc(100vh - 60px)' },

  sidebar: { width: 220, background: '#fff', borderRight: '1px solid #e5e5e5', padding: '1.5rem 0', flexShrink: 0, overflowY: 'auto' },
  sideSection: { marginBottom: '1.5rem' },
  sideLabel: { fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#bbb', padding: '0 1.25rem', marginBottom: 6 },
  sideItem: { display: 'flex', alignItems: 'center', padding: '8px 1.25rem', fontSize: 13, color: '#888', cursor: 'pointer', borderLeft: '2px solid transparent', transition: 'all 0.12s' },
  sideItemActive: { background: '#f5f5f3', color: '#1a1a18', borderLeftColor: '#1a1a18', fontWeight: 600 },
  sideItemText: { flex: 1 },
  sideCount: { fontSize: 11, color: '#bbb', background: '#f5f5f3', borderRadius: 99, padding: '1px 7px' },
  storageBlock: { padding: '0 1.25rem' },
  storageMeta: { display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#bbb', marginBottom: 6 },
  storageBarBg: { height: 2, background: '#e5e5e5', borderRadius: 99, overflow: 'hidden' },
  storageBarFill: { height: '100%', background: '#1a1a18', borderRadius: 99, transition: 'width 0.5s' },

  content: { flex: 1, overflowY: 'auto', padding: '2rem' },
  centered: { textAlign: 'center', padding: '4rem', color: '#888', fontSize: 14 },
  errorBox: { background: '#fff0f0', border: '1px solid #fcc', borderRadius: 10, padding: '1.5rem', color: '#c00', fontSize: 13, lineHeight: 1.6 },

  statsRow: { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 12, marginBottom: '2rem' },
  statCard: { background: '#fff', border: '1px solid #e5e5e5', borderRadius: 12, padding: '1rem 1.25rem' },
  statLabel: { fontSize: 10, color: '#bbb', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 600 },
  statValue: { fontSize: 26, fontWeight: 700, color: '#1a1a18', letterSpacing: '-0.02em' },
  statSub: { fontSize: 11, color: '#aaa', marginTop: 3 },

  tabs: { display: 'flex', borderBottom: '1px solid #e5e5e5', marginBottom: '1.5rem' },
  tab: { fontSize: 13, padding: '8px 16px', cursor: 'pointer', color: '#aaa', borderBottom: '2px solid transparent', marginBottom: -1, transition: 'color 0.12s', fontFamily: 'inherit' },
  tabActive: { color: '#1a1a18', fontWeight: 600, borderBottomColor: '#1a1a18' },

  foldersGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px,1fr))', gap: 12 },
  folderCard: { background: '#fff', border: '1px solid #e5e5e5', borderRadius: 12, padding: '1.25rem 1rem 1rem', cursor: 'pointer', transition: 'border-color 0.15s, transform 0.12s', position: 'relative' },
  folderThumb: { width: '100%', height: 80, background: '#f5f5f3', borderRadius: 8, marginBottom: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26 },
  folderBadge: { position: 'absolute', top: 10, right: 10, fontSize: 10, padding: '2px 7px', borderRadius: 99, fontWeight: 600 },
  badgeV: { background: '#f0f0f0', color: '#1a1a18' },
  badgeP: { background: '#f0f0f0', color: '#1a1a18' },
  badgeA: { background: '#f0f0f0', color: '#1a1a18' },
  badgeM: { background: '#1a1a18', color: '#fff' },
  folderName: { fontSize: 13, fontWeight: 600, color: '#1a1a18', marginBottom: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  folderMeta: { fontSize: 11, color: '#bbb' },

  tableWrap: { background: '#fff', border: '1px solid #e5e5e5', borderRadius: 12, overflow: 'hidden' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  th: { textAlign: 'left', padding: '10px 16px', fontSize: 10, fontWeight: 700, color: '#bbb', textTransform: 'uppercase', letterSpacing: '0.08em', background: '#f5f5f3', borderBottom: '1px solid #e5e5e5' },
  tr: { transition: 'background 0.1s' },
  td: { padding: '11px 16px', color: '#1a1a18', borderBottom: '1px solid #f0f0f0', verticalAlign: 'middle' },
  fileNameCell: { display: 'flex', alignItems: 'center', gap: 10 },
  fileIcon: { width: 28, height: 28, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, flexShrink: 0, background: '#f0f0f0', color: '#1a1a18', fontWeight: 700 },
  fileLink: { color: '#1a1a18', textDecoration: 'none', fontWeight: 500 },
  purposeTag: { display: 'inline-block', fontSize: 11, padding: '2px 8px', borderRadius: 99, background: '#f5f5f3', color: '#888', border: '1px solid #e5e5e5' },
  deleteBtn: { background: 'none', border: 'none', cursor: 'pointer', color: '#ccc', fontSize: 18, padding: '0 4px', fontFamily: 'inherit', lineHeight: 1 },

  emptyState: { textAlign: 'center', padding: '4rem 1rem', color: '#bbb', fontSize: 14 },

  backBtn: { background: 'none', border: 'none', cursor: 'pointer', color: '#888', fontSize: 13, padding: 0, fontFamily: 'inherit', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: 6 },
  folderDetailHeader: { display: 'flex', alignItems: 'center', gap: 14, marginBottom: '1.5rem' },
  folderDetailIcon: { width: 52, height: 52, background: '#f5f5f3', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, border: '1px solid #e5e5e5' },

  modalOverlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  modal: { background: '#fff', borderRadius: 14, border: '1px solid #e5e5e5', width: 460, maxWidth: '95vw', padding: '2rem' },
  modalTitle: { fontSize: 18, fontWeight: 700, color: '#1a1a18', marginBottom: '1.5rem', letterSpacing: '-0.01em' },
  dropZone: { display: 'block', border: '1.5px dashed #ccc', borderRadius: 10, padding: '2rem', textAlign: 'center', color: '#aaa', fontSize: 13, cursor: 'pointer', marginBottom: '1rem' },
  selectedFile: { fontSize: 12, color: '#888', marginBottom: '1rem', padding: '8px 12px', background: '#f5f5f3', borderRadius: 8 },
  field: { marginBottom: '1rem' },
  fieldLabel: { fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#bbb', display: 'block', marginBottom: 5, fontWeight: 700 },
  fieldInput: { width: '100%', background: '#f5f5f3', border: '1px solid #e5e5e5', borderRadius: 8, padding: '9px 12px', fontSize: 14, color: '#1a1a18', outline: 'none', fontFamily: 'inherit' },
  modalActions: { display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: '1.5rem' },
  btnCancel: { background: 'transparent', border: '1px solid #e5e5e5', borderRadius: 8, padding: '8px 18px', fontSize: 13, color: '#888', cursor: 'pointer', fontFamily: 'inherit' },
  btnSave: { background: '#1a1a18', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 20px', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' },
}
