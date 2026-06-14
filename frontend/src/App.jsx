import { useState, useRef, useCallback, useEffect } from 'react';

const API_BASE = '/api';

/* ========== 候选人搜索选择组件 ========== */
function CandidateSearchSelect({ candidates, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef(null);
  const inputRef = useRef(null);

  const selected = candidates.find((c) => c.id === value);

  const filtered = candidates.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase())
  );

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSelect = (id) => {
    onChange(id);
    setSearch('');
    setOpen(false);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange('');
    setSearch('');
    setOpen(false);
  };

  return (
    <div className="candidate-search-wrap" ref={ref}>
      <div
        className={`candidate-search-input${open ? ' open' : ''}${value ? ' has-value' : ''}`}
        onClick={() => {
          setOpen(true);
          setTimeout(() => inputRef.current?.focus(), 0);
        }}
      >
        {value && !open ? (
          <>
            <span className="candidate-search-selected">{selected?.name || ''}</span>
            <button className="candidate-search-clear" onClick={handleClear}>✕</button>
          </>
        ) : (
          <input
            ref={inputRef}
            className="candidate-search-field"
            placeholder={value ? selected?.name : '搜索或选择候选人...'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { setOpen(false); setSearch(''); }
            }}
          />
        )}
        <span className="candidate-search-arrow">{open ? '▲' : '▼'}</span>
      </div>
      {open && (
        <div className="candidate-search-dropdown">
          {filtered.length === 0 ? (
            <div className="candidate-search-empty">无匹配候选人</div>
          ) : (
            filtered.map((c) => (
              <div
                key={c.id}
                className={`candidate-search-option${c.id === value ? ' active' : ''}`}
                onClick={() => handleSelect(c.id)}
              >
                <span className="candidate-search-name">{c.name}</span>
                <span className="candidate-search-id">{c.id.slice(0, 8)}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

const CATEGORIES = [
  { key: 'resume', label: '简历上传', icon: '📄', color: '#4f46e5', colorLight: '#eef2ff', accept: '.pdf,.doc,.docx,.txt' },
  { key: 'chat-screenshot', label: '对话截图上传', icon: '💬', color: '#0891b2', colorLight: '#ecfeff', accept: 'image/*' },
  { key: 'interview-record', label: '面试记录上传', icon: '🎙️', color: '#7c3aed', colorLight: '#f5f3ff', accept: '.pdf,.doc,.docx,.txt,.mp3,.wav,.mp4,.avi,.mov' },
];

function formatSize(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function isImage(name) {
  return /\.(jpe?g|png|gif|webp|bmp|svg)$/i.test(name);
}

function getFileIcon(name) {
  const ext = name.split('.').pop().toLowerCase();
  const map = {
    pdf: '📄', doc: '📝', docx: '📝', xls: '📊', xlsx: '📊',
    ppt: '📊', pptx: '📊', zip: '📦', rar: '📦', '7z': '📦',
    mp4: '🎬', avi: '🎬', mov: '🎬', mp3: '🎵', wav: '🎵',
    txt: '📃', json: '📃', csv: '📊',
  };
  return map[ext] || '📎';
}

/* ========== 候选人管理组件 ========== */
function CandidateManager({ onCandidateChange }) {
  const [candidates, setCandidates] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);

  const fetchCandidates = async () => {
    try {
      const res = await fetch(`${API_BASE}/candidates`);
      const data = await res.json();
      if (data.success) setCandidates(data.data);
    } catch {}
  };

  useEffect(() => { fetchCandidates(); }, []);

  const createCandidate = async () => {
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch(`${API_BASE}/candidates`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setNewName('');
        setShowCreate(false);
        fetchCandidates();
        onCandidateChange?.();
      } else {
        alert('创建失败：' + (data.message || '未知错误'));
      }
    } catch {
      alert('创建出错，请检查网络');
    } finally {
      setCreating(false);
    }
  };

  const deleteCandidate = async (id) => {
    if (!confirm('确定删除该候选人吗？')) return;
    try {
      const res = await fetch(`${API_BASE}/candidates/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        fetchCandidates();
        onCandidateChange?.();
      }
    } catch {}
  };

  return (
    <div className="card" style={{ borderTop: '3px solid #f59e0b' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ color: '#f59e0b', margin: 0 }}>
          <span style={{ fontSize: 20 }}>👤</span> 候选人管理
        </h2>
        <button
          className="btn btn-primary btn-sm"
          onClick={() => setShowCreate(!showCreate)}
          style={{ background: '#f59e0b' }}
        >
          {showCreate ? '取消' : '+ 新建候选人'}
        </button>
      </div>

      {showCreate && (
        <div className="create-candidate-form">
          <input
            type="text"
            placeholder="输入候选人姓名"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && createCandidate()}
            className="input-field"
            autoFocus
          />
          <button
            className="btn btn-primary btn-sm"
            onClick={createCandidate}
            disabled={creating || !newName.trim()}
            style={{ background: '#f59e0b' }}
          >
            {creating ? '创建中...' : '确认创建'}
          </button>
        </div>
      )}

      {candidates.length === 0 ? (
        <div className="empty-state" style={{ padding: '20px' }}>
          暂无候选人，请先新建候选人
        </div>
      ) : (
        <div className="candidate-list">
          {candidates.map((c) => (
            <div key={c.id} className="candidate-item">
              <div className="candidate-info">
                <span className="candidate-name">{c.name}</span>
                <span className="candidate-id">ID: {c.id.slice(0, 8)}...</span>
              </div>
              <button
                className="btn btn-danger btn-sm"
                onClick={() => deleteCandidate(c.id)}
              >
                删除
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ========== 单分类上传组件 ========== */
function CategoryUpload({ category, onUploaded, onWorkflowResult }) {
  const { key, label, icon, color, colorLight, accept } = category;
  const [files, setFiles] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  const inputRef = useRef(null);

  // 获取候选人列表
  useEffect(() => {
    const fetchCandidates = async () => {
      try {
        const res = await fetch(`${API_BASE}/candidates`);
        const data = await res.json();
        if (data.success) setCandidates(data.data);
      } catch {}
    };
    fetchCandidates();
  }, []);

  const handleFiles = (fileList) => {
    setFiles((prev) => [...prev, ...Array.from(fileList)]);
    setResult(null);
  };

  const removeFile = (index) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const onDrop = useCallback((e) => {
    e.preventDefault();
    setDragging(false);
    handleFiles(e.dataTransfer.files);
  }, []);

  const onDragOver = useCallback((e) => {
    e.preventDefault();
    setDragging(true);
  }, []);

  const onDragLeave = useCallback(() => setDragging(false), []);

  const upload = async () => {
    if (files.length === 0) return;
    // 简历/对话截图/面试记录必须选择候选人才能写入智能表
    if (!selectedCandidateId && (key === 'resume' || key === 'chat-screenshot' || key === 'interview-record')) {
      setResult({ type: 'error', msg: '请先选择候选人，否则无法写入智能表！' });
      return;
    }
    setUploading(true);
    setProgress(0);
    setResult(null);

    try {
      const formData = new FormData();
      if (files.length === 1) {
        formData.append('file', files[0]);
      } else {
        files.forEach((f) => formData.append('files', f));
      }
      // 添加候选人ID
      if (selectedCandidateId) {
        formData.append('candidateId', selectedCandidateId);
      }

      const endpoint =
        files.length === 1
          ? `${API_BASE}/upload/${key}`
          : `${API_BASE}/upload/${key}/multiple`;

      const xhr = new XMLHttpRequest();
      xhr.open('POST', endpoint);

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100));
      };

      const response = await new Promise((resolve, reject) => {
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(JSON.parse(xhr.responseText));
          } else {
            reject(new Error(xhr.statusText));
          }
        };
        xhr.onerror = () => reject(new Error('网络错误'));
        xhr.send(formData);
      });

      if (response.success) {
        const sheetMsg = response.smartsheet
          ? ` | 智能表${response.smartsheet.action === 'update' ? '已更新' : '已新增'}`
          : '';
        setResult({ type: 'success', msg: `成功上传 ${files.length} 个文件${sheetMsg}` });
        if (response.workflow && (key === 'resume' || key === 'chat-screenshot' || key === 'interview-record')) {
          onWorkflowResult?.(response.workflow, response.cozeFile, response.smartsheet);
        }
        setFiles([]);
        onUploaded?.();
      } else {
        setResult({ type: 'error', msg: response.message || '上传失败' });
      }
    } catch (err) {
      setResult({ type: 'error', msg: '上传出错: ' + err.message });
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  return (
    <div className="card" style={{ borderTop: `3px solid ${color}` }}>
      <h2 style={{ color }}>
        <span style={{ fontSize: 22 }}>{icon}</span> {label}
      </h2>

      {/* 候选人选择（支持搜索） */}
      <div className="candidate-select-area">
        <label className="candidate-label">选择候选人：</label>
        <CandidateSearchSelect
          candidates={candidates}
          value={selectedCandidateId}
          onChange={setSelectedCandidateId}
        />
        {!selectedCandidateId && (
          <span className="candidate-hint">请先选择候选人，否则无法写入智能表</span>
        )}
      </div>

      <div
        className={`dropzone ${dragging ? 'active' : ''}`}
        style={dragging ? { borderColor: color, background: colorLight } : {}}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onClick={() => inputRef.current?.click()}
      >
        <div className="dropzone-icon">{icon}</div>
        <div className="dropzone-text">拖拽文件到此处，或点击选择</div>
        <div className="dropzone-hint">支持图片和各类文件，单文件最大 50MB</div>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={accept}
          style={{ display: 'none' }}
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>

      {files.length > 0 && (
        <>
          <div className="preview-list">
            {files.map((f, i) => (
              <div key={i} className="preview-item">
                {isImage(f.name) ? (
                  <img className="preview-thumb" src={URL.createObjectURL(f)} alt="" />
                ) : (
                  <div className="preview-icon" style={{ background: colorLight }}>{getFileIcon(f.name)}</div>
                )}
                <div className="preview-info">
                  <div className="preview-name">{f.name}</div>
                  <div className="preview-size">{formatSize(f.size)}</div>
                </div>
                <button className="preview-remove" onClick={() => removeFile(i)}>✕</button>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 16, display: 'flex', gap: 10, alignItems: 'center' }}>
            <button className="btn btn-primary" onClick={upload} disabled={uploading} style={{ background: color }}>
              {uploading ? '上传中...' : '开始上传'}
            </button>
            <button
              className="btn btn-sm"
              onClick={() => setFiles([])}
              disabled={uploading}
              style={{ background: '#f1f5f9' }}
            >
              清空
            </button>
          </div>
        </>
      )}

      {uploading && (
        <div className="progress-bar">
          <div className="progress-fill" style={{ width: `${progress}%`, background: color }} />
        </div>
      )}

      {result && (
        <div className={`result-msg ${result.type}`}>{result.msg}</div>
      )}
    </div>
  );
}

/* ========== 分类文件列表组件 ========== */
function CategoryFileList({ category, refreshKey }) {
  const { key, label, icon, color, colorLight } = category;
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(null); // 正在删除的文件名
  const [confirmDelete, setConfirmDelete] = useState(null); // { filename, displayName }

  const fetchFiles = async () => {
    try {
      const res = await fetch(`${API_BASE}/files/${key}`);
      const data = await res.json();
      if (data.success) setFiles(data.data);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchFiles(); }, [refreshKey]);

  const handleDeleteClick = (filename) => {
    const file = files.find((f) => f.filename === filename);
    const displayName = file?.originalName || filename;
    setConfirmDelete({ filename, displayName });
  };

  const deleteFile = async (filename) => {
    setConfirmDelete(null);
    setDeleting(filename);
    try {
      const res = await fetch(`${API_BASE}/files/${key}/${encodeURIComponent(filename)}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setFiles((prev) => prev.filter((f) => f.filename !== filename));
      } else {
        alert('删除失败：' + (data.message || '服务器错误'));
      }
    } catch {
      alert('删除出错，请检查网络连接');
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div className="card" style={{ borderTop: `3px solid ${color}` }}>
      <h2 style={{ color }}>
        <span style={{ fontSize: 20 }}>{icon}</span> {label}
        {files.length > 0 && (
          <span style={{ fontSize: 14, color: '#64748b', fontWeight: 400 }}>({files.length})</span>
        )}
      </h2>
      {loading ? (
        <div className="loading">加载中...</div>
      ) : files.length === 0 ? (
        <div className="empty-state">暂无文件，快去上传吧 🚀</div>
      ) : (
        <div className="file-list">
          {files.map((f) => {
            const isDeletingThis = deleting === f.filename;
            return (
              <div key={f.filename} className={`file-item ${isDeletingThis ? 'deleting' : ''}`}>
                {isImage(f.filename) ? (
                  <img className="file-thumb" src={f.url} alt="" />
                ) : (
                  <div className="file-icon" style={{ background: colorLight }}>{getFileIcon(f.filename)}</div>
                )}
                <div className="file-info">
                  <div className="file-name">{f.originalName || f.filename}</div>
                  <div className="file-meta">
                    <span>{formatSize(f.size)}</span>
                    <span>{new Date(f.uploadTime).toLocaleString('zh-CN')}</span>
                  </div>
                </div>
                <div className="file-actions">
                  <a
                    className="btn btn-sm"
                    href={f.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ background: colorLight, color }}
                  >
                    查看
                  </a>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => handleDeleteClick(f.filename)}
                    disabled={isDeletingThis}
                  >
                    {isDeletingThis ? '删除中...' : '删除'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 删除确认对话框 */}
      {confirmDelete && (
        <div className="modal-overlay" onClick={() => setConfirmDelete(null)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">确认删除</div>
            <div className="modal-body">
              确定要删除「{confirmDelete.displayName}」吗？<br />
              <span style={{ color: '#ef4444', fontSize: 13 }}>此操作不可恢复。</span>
            </div>
            <div className="modal-actions">
              <button className="btn btn-sm" onClick={() => setConfirmDelete(null)}>取消</button>
              <button className="btn btn-danger btn-sm" onClick={() => deleteFile(confirmDelete.filename)}>确认删除</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ========== 工作流结果展示组件 ========== */
function WorkflowResultPanel({ data, cozeFile, smartsheet }) {
  const [expanded, setExpanded] = useState(true);

  // 解析工作流返回的 data
  let parsedData = null;
  let parseError = null;
  if (data?.data) {
    try {
      parsedData = JSON.parse(data.data);
    } catch {
      parseError = data.data;
    }
  }

  const isSuccess = data?.code === 0;
  const sheetSuccess = smartsheet?.action === 'update' || smartsheet?.action === 'add';

  return (
    <div className="card workflow-panel">
      <div className="workflow-header" onClick={() => setExpanded(!expanded)}>
        <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className={isSuccess ? 'wf-status wf-success' : 'wf-status wf-error'}>
            {isSuccess ? '✓' : '✗'}
          </span>
          🤖 工作流执行结果
        </h2>
        <span className={`wf-toggle ${expanded ? 'open' : ''}`}>{'▶'}</span>
      </div>

      {expanded && (
        <div className="workflow-body">
          {/* 状态概览 */}
          <div className="wf-overview">
            <div className="wf-item">
              <span className="wf-label">状态</span>
              <span className={`wf-value ${isSuccess ? 'success' : 'error'}`}>
                {isSuccess ? '成功' : `失败 (${data?.msg || data?.detail?.logid || '未知错误'})`}
              </span>
            </div>
            {data?.execute_id && (
              <div className="wf-item">
                <span className="wf-label">执行ID</span>
                <span className="wf-value mono">{data.execute_id}</span>
              </div>
            )}
            {cozeFile && (
              <div className="wf-item">
                <span className="wf-label">Coze文件ID</span>
                <span className="wf-value mono">{cozeFile.id || '-'}</span>
              </div>
            )}
            {data?.usage && (
              <div className="wf-item">
                <span className="wf-label">Token用量</span>
                <span className="wf-value">
                  输入: {data.usage.input_count} / 输出: {data.usage.output_count} / 总计: {data.usage.token_count}
                </span>
              </div>
            )}
            {smartsheet && (
              <div className="wf-item">
                <span className="wf-label">智能表写入</span>
                <span className={`wf-value ${sheetSuccess ? 'success' : 'error'}`}>
                  {sheetSuccess
                    ? `已${smartsheet.action === 'update' ? '更新' : '新增'}记录`
                    : '未写入'}
                </span>
              </div>
            )}
          </div>

          {/* 解析后的输出内容 */}
          {(parsedData || parseError) && (
            <div className="wf-output-section">
              <h3>📋 输出内容</h3>
              <pre className="wf-output">
                {parsedData
                  ? typeof parsedData === 'object'
                    ? JSON.stringify(parsedData, null, 2)
                    : String(parsedData)
                  : String(parseError)}
              </pre>
            </div>
          )}

          {/* 原始JSON（可折叠） */}
          <details className="wf-raw">
            <summary>原始响应 JSON</summary>
            <pre>{JSON.stringify(data, null, 2)}</pre>
          </details>
        </div>
      )}
    </div>
  );
}

/* ========== 主应用 ========== */
export default function App() {
  const [activeTab, setActiveTab] = useState('resume');
  const [refreshKey, setRefreshKey] = useState(0);
  const [workflowData, setWorkflowData] = useState(null);
  const [cozeFileInfo, setCozeFileInfo] = useState(null);
  const [smartsheetResult, setSmartsheetResult] = useState(null);
  const [candidateRefreshKey, setCandidateRefreshKey] = useState(0);

  const currentCat = CATEGORIES.find((c) => c.key === activeTab);
  const hasWorkflow = activeTab === 'resume' || activeTab === 'chat-screenshot' || activeTab === 'interview-record';

  const handleWorkflowResult = (wfData, cozeFile, smartsheet) => {
    setWorkflowData(wfData);
    setCozeFileInfo(cozeFile || null);
    setSmartsheetResult(smartsheet || null);
  };

  return (
    <div className="app">
      <div className="header">
        <h1>📁 HR 记录上传系统</h1>
        <p>简历、对话截图、面试记录分类管理与上传 · 自动写入腾讯文档智能表</p>
      </div>

      {/* Tab 切换 */}
      <div className="tabs">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.key}
            className={`tab ${activeTab === cat.key ? 'active' : ''}`}
            style={activeTab === cat.key ? { color: cat.color, borderBottomColor: cat.color } : {}}
            onClick={() => setActiveTab(cat.key)}
          >
            <span className="tab-icon">{cat.icon}</span>
            {cat.label}
          </button>
        ))}
        <button
          className={`tab ${activeTab === 'candidates' ? 'active' : ''}`}
          style={activeTab === 'candidates' ? { color: '#f59e0b', borderBottomColor: '#f59e0b' } : {}}
          onClick={() => setActiveTab('candidates')}
        >
          <span className="tab-icon">👤</span>
          候选人管理
        </button>
      </div>

      {activeTab === 'candidates' ? (
        <CandidateManager
          onCandidateChange={() => setCandidateRefreshKey((k) => k + 1)}
        />
      ) : (
        <>
          {/* 当前分类的上传 + 文件列表 */}
          <CategoryUpload
            category={currentCat}
            onUploaded={() => setRefreshKey((k) => k + 1)}
            onWorkflowResult={handleWorkflowResult}
          />

          {/* 工作流结果（简历和对话截图分类显示） */}
          {hasWorkflow && workflowData && (
            <WorkflowResultPanel data={workflowData} cozeFile={cozeFileInfo} smartsheet={smartsheetResult} />
          )}

          <CategoryFileList
            category={currentCat}
            refreshKey={refreshKey}
          />
        </>
      )}
    </div>
  );
}
