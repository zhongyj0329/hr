const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const app = express();
const PORT = process.env.PORT || 3001;

// Coze 工作流配置
const COZE_API_URL = process.env.COZE_API_URL || 'https://api.coze.cn/v1/workflow/run';
const COZE_API_TOKEN = process.env.COZE_API_TOKEN || '';
const COZE_RESUME_WORKFLOW_ID = process.env.COZE_RESUME_WORKFLOW_ID || '';
const COZE_CHAT_WORKFLOW_ID = process.env.COZE_CHAT_WORKFLOW_ID || '';
const COZE_INTERVIEW_WORKFLOW_ID = process.env.COZE_INTERVIEW_WORKFLOW_ID || '';

// 腾讯文档智能表配置
const TXDOC_API_BASE = process.env.TXDOC_API_BASE || 'https://docs.qq.com/openapi/smartbook/v2';
const TXDOC_FILE_ID = process.env.TXDOC_FILE_ID || '';
const TXDOC_SHEET_ID = process.env.TXDOC_SHEET_ID || '';
const TXDOC_ACCESS_TOKEN = process.env.TXDOC_ACCESS_TOKEN || '';
const TXDOC_CLIENT_ID = process.env.TXDOC_CLIENT_ID || '';
const TXDOC_OPEN_ID = process.env.TXDOC_OPEN_ID || '';

// 候选人数据存储文件
const CANDIDATES_FILE = path.join(__dirname, 'candidates.json');

// 上传文件到 Coze 文件服务，返回 file_id
async function uploadFileToCoze(filePath, fileName) {
  try {
    const formData = new FormData();
    // Node.js 环境下用 Buffer 构造 Blob
    const fileBuffer = fs.readFileSync(filePath);
    formData.append('file', new Blob([fileBuffer], { type: 'application/octet-stream' }), fileName);

    const response = await fetch('https://api.coze.cn/v1/files/upload', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${COZE_API_TOKEN}`,
      },
      body: formData,
    });
    const data = await response.json();
    console.log('Coze 文件上传返回:', JSON.stringify(data, null, 2));
    if (data.code === 0 && data.data) {
      return data.data; // { id, file_name, bytes, created_at }
    }
    return null;
  } catch (err) {
    console.error('Coze 文件上传失败:', err.message);
    return null;
  }
}

// 调用 Coze 工作流
async function runCozeWorkflow(workflowId, params = {}) {
  try {
    const response = await fetch(COZE_API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${COZE_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        workflow_id: workflowId,
        parameters: params,
      }),
    });
    const data = await response.json();
    console.log('Coze 工作流返回:', JSON.stringify(data, null, 2));
    return data;
  } catch (err) {
    console.error('Coze 工作流调用失败:', err.message);
    return { error: err.message };
  }
}

// 分类定义
const CATEGORIES = ['resume', 'chat-screenshot', 'interview-record'];

// 确保各分类上传目录存在
const uploadBaseDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadBaseDir)) {
  fs.mkdirSync(uploadBaseDir, { recursive: true });
}
CATEGORIES.forEach((cat) => {
  const dir = path.join(uploadBaseDir, cat);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// 初始化候选人数据文件
if (!fs.existsSync(CANDIDATES_FILE)) {
  fs.writeFileSync(CANDIDATES_FILE, JSON.stringify([], null, 2), 'utf-8');
}

// 读取/写入候选人数据
function readCandidates() {
  try {
    return JSON.parse(fs.readFileSync(CANDIDATES_FILE, 'utf-8'));
  } catch {
    return [];
  }
}
function writeCandidates(data) {
  fs.writeFileSync(CANDIDATES_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

// 中间件
app.use(cors());
app.use(express.json());
// 静态文件访问
app.use('/uploads', express.static(uploadBaseDir));

// ============ 腾讯文档智能表 API ============

// 通用请求函数
async function txdocRequest(body) {
  const url = `${TXDOC_API_BASE}/files/${TXDOC_FILE_ID}/sheets/${TXDOC_SHEET_ID}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Access-Token': TXDOC_ACCESS_TOKEN,
      'Client-Id': TXDOC_CLIENT_ID,
      'Open-Id': TXDOC_OPEN_ID,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  console.log('腾讯文档API返回:', JSON.stringify(data, null, 2));
  return data;
}

// 查询智能表字段列表
async function getSmartSheetFields() {
  const result = await txdocRequest({ getFields: { offset: 0, limit: 100 } });
  if (result.ret === 0 && result.data?.getFields) {
    return result.data.getFields.fields || [];
  }
  return [];
}

// 查询智能表记录
async function getSmartSheetRecords(offset = 0, limit = 100) {
  const result = await txdocRequest({ getRecords: { offset, limit } });
  if (result.ret === 0 && result.data?.getRecords) {
    return result.data.getRecords;
  }
  return { records: [], total: 0, hasMore: false };
}

// 根据 candidateId 查找记录
async function findRecordByCandidateId(candidateId) {
  let offset = 0;
  const limit = 100;
  while (true) {
    const result = await getSmartSheetRecords(offset, limit);
    const record = result.records?.find((r) => {
      const idVal = r.values?.candidateId;
      if (Array.isArray(idVal) && idVal[0]?.text === candidateId) return true;
      return false;
    });
    if (record) return record;
    if (!result.hasMore) break;
    offset = result.next || offset + limit;
  }
  return null;
}

// 添加记录
async function addSmartSheetRecord(values) {
  const result = await txdocRequest({
    addRecords: {
      records: [{ values }],
    },
  });
  return result;
}

// 删除记录
async function deleteSmartSheetRecords(recordIDs) {
  const result = await txdocRequest({
    deleteRecords: {
      recordIDs,
    },
  });
  return result;
}

// 更新记录
async function updateSmartSheetRecord(recordID, values) {
  const result = await txdocRequest({
    updateRecords: {
      records: [{ recordID, values }],
    },
  });
  return result;
}

// ============ 工作流输出解析 ============

// 解析简历输出："[\"钟宇婕\", 年龄未提及, \"女\",\"硕士\"]"
function parseResumeOutput(output) {
  try {
    // 尝试直接解析JSON
    const arr = JSON.parse(output);
    if (Array.isArray(arr)) {
      return {
        候选人姓名: arr[0] || '',
        年龄: String(arr[1] || ''),
        性别: arr[2] || '',
        学历: arr[3] || '',
      };
    }
  } catch {
    // 处理非标准JSON（如 "年龄未提及" 没有引号）
    const fixed = output.replace(/(?<=[,\[])\s*([^",\[\]]+?)\s*(?=[,\]])/g, '"$1"');
    try {
      const arr = JSON.parse(fixed);
      if (Array.isArray(arr)) {
        return {
          候选人姓名: arr[0] || '',
          年龄: String(arr[1] || ''),
          性别: arr[2] || '',
          学历: arr[3] || '',
        };
      }
    } catch {}
  }
  return { 简历原始输出: output };
}

// 解析对话截图输出："[\"钟宇婕\",\"5k\",\"8k\"]"
function parseChatOutput(output) {
  try {
    const arr = JSON.parse(output);
    if (Array.isArray(arr)) {
      return {
        候选人姓名: arr[0] || '',
        当前薪资: arr[1] || '',
        期望薪资: arr[2] || '',
      };
    }
  } catch {}
  return { 对话原始输出: output };
}

// 解析面试记录输出："候选人姓名：钟宇婕\n- stage：一面\n- score：82分"
function parseInterviewOutput(output) {
  const nameMatch = output.match(/候选人姓名[：:]\s*(.+)/);
  const stageMatch = output.match(/stage[：:]\s*(.+)/);
  const scoreMatch = output.match(/score[：:]\s*(\d+)/);
  if (nameMatch || stageMatch || scoreMatch) {
    return {
      候选人姓名: nameMatch?.[1]?.trim() || '',
      面试轮次: stageMatch?.[1]?.trim() || '',
      面试评分: scoreMatch ? Number(scoreMatch[1]) : '',
    };
  }
  return { 面试原始输出: output };
}

// 根据分类解析工作流输出
function parseWorkflowOutput(category, outputStr) {
  if (!outputStr) return {};
  // 工作流返回的 data 字段是 JSON 字符串，里面可能有 output 字段
  let output = outputStr;
  try {
    const parsed = JSON.parse(outputStr);
    output = parsed.output || outputStr;
  } catch {}
  switch (category) {
    case 'resume': return parseResumeOutput(output);
    case 'chat-screenshot': return parseChatOutput(output);
    case 'interview-record': return parseInterviewOutput(output);
    default: return { 原始输出: output };
  }
}

// 缓存智能表字段名列表
let cachedFieldTitles = null;
async function getSmartSheetFieldTitles() {
  if (cachedFieldTitles) return cachedFieldTitles;
  const fields = await getSmartSheetFields();
  cachedFieldTitles = new Set(fields.map((f) => f.fieldTitle));
  console.log('智能表字段列表:', [...cachedFieldTitles]);
  return cachedFieldTitles;
}
function invalidateFieldCache() {
  cachedFieldTitles = null;
}

// 将解析结果转换为智能表 values 格式（文本字段用 [{type:"text", text:...}]，数字字段用数字）
// onlyExisting: 如果提供字段名集合，只包含该集合中存在的字段
function toSmartSheetValues(parsed, candidateId, onlyExisting = null) {
  const values = {};
  if (candidateId) {
    values.candidateId = [{ type: 'text', text: candidateId }];
  }
  for (const [key, val] of Object.entries(parsed)) {
    if (val === '' || val === undefined || val === null) continue;
    if (onlyExisting && !onlyExisting.has(key)) {
      console.log(`跳过不存在的字段: ${key}`);
      continue;
    }
    if (key === '面试评分') {
      values[key] = Number(val) || 0;
    } else {
      values[key] = [{ type: 'text', text: String(val) }];
    }
  }
  // 添加更新时间（日期字段 type=4 使用时间戳格式）
  if (!onlyExisting || onlyExisting.has('最后更新时间')) {
    values.最后更新时间 = [{ type: 'dateTime', valueDateTime: { timestamp: Date.now() } }];
  }
  return values;
}

// 修复中文文件名编码（浏览器上传时UTF-8被错误解析为Latin-1）
function fixFilenameEncoding(name) {
  try {
    const decoded = Buffer.from(name, 'latin1').toString('utf-8');
    // 如果解码后包含非法字符则返回原名
    if (/[\uFFFD]/.test(decoded)) return name;
    return decoded;
  } catch {
    return name;
  }
}

// 配置 multer 存储（按分类子目录存放）
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const category = req.params.category;
    if (!CATEGORIES.includes(category)) {
      return cb(new Error('无效的分类'));
    }
    cb(null, path.join(uploadBaseDir, category));
  },
  filename: (req, file, cb) => {
    const originalName = fixFilenameEncoding(file.originalname);
    const ext = path.extname(originalName);
    const name = path.basename(originalName, ext);
    const uniqueName = `${name}_${Date.now()}${ext}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
});

// ============ 接口 ============

// 查询智能表字段（调试用）
app.get('/api/smartsheet/fields', async (req, res) => {
  try {
    const fields = await getSmartSheetFields();
    res.json({ success: true, data: fields });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 查询智能表记录（调试用）
app.get('/api/smartsheet/records', async (req, res) => {
  try {
    const result = await getSmartSheetRecords(0, 20);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ============ 候选人管理接口 ============

// 获取所有候选人
app.get('/api/candidates', (req, res) => {
  const candidates = readCandidates();
  res.json({ success: true, data: candidates });
});

// 新建候选人
app.post('/api/candidates', async (req, res) => {
  const { name } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ success: false, message: '候选人姓名不能为空' });
  }
  const candidates = readCandidates();
  const candidateId = crypto.randomUUID();
  const candidate = {
    id: candidateId,
    name: name.trim(),
    createdAt: new Date().toISOString(),
  };
  candidates.push(candidate);
  writeCandidates(candidates);

  // 在智能表中创建对应记录
  try {
    const existingFields = await getSmartSheetFieldTitles();
    const sheetValues = {
      candidateId: [{ type: 'text', text: candidateId }],
      候选人姓名: [{ type: 'text', text: name.trim() }],
    };
    if (existingFields.has('最后更新时间')) {
      sheetValues.最后更新时间 = [{ type: 'dateTime', valueDateTime: { timestamp: Date.now() } }];
    }
    const sheetResult = await addSmartSheetRecord(sheetValues);
    console.log('创建候选人智能表记录结果:', JSON.stringify(sheetResult).substring(0, 300));
    candidate.sheetRecordID = sheetResult?.data?.addRecords?.records?.[0]?.recordID || null;
    // 更新本地存储的 recordID
    writeCandidates(candidates);
  } catch (err) {
    console.error('智能表创建记录失败:', err.message);
  }

  res.json({ success: true, data: candidate });
});

// 删除候选人
app.delete('/api/candidates/:id', (req, res) => {
  const { id } = req.params;
  let candidates = readCandidates();
  const index = candidates.findIndex((c) => c.id === id);
  if (index === -1) {
    return res.status(404).json({ success: false, message: '候选人不存在' });
  }
  candidates.splice(index, 1);
  writeCandidates(candidates);
  res.json({ success: true, message: '删除成功' });
});

// ============ 文件上传接口 ============

// 将工作流结果写入智能表
async function writeToSmartSheet(category, candidateId, workflowResult) {
  if (!candidateId || !workflowResult) {
    console.log('writeToSmartSheet 跳过: candidateId=', candidateId, 'workflowResult=', !!workflowResult);
    return null;
  }
  // 提取工作流 output
  let outputStr = null;
  if (workflowResult.code === 0 && workflowResult.data) {
    try {
      const parsed = JSON.parse(workflowResult.data);
      outputStr = parsed.output || workflowResult.data;
    } catch {
      outputStr = workflowResult.data;
    }
  }
  if (!outputStr) {
    console.log('writeToSmartSheet: 无法提取工作流输出, workflowResult=', JSON.stringify(workflowResult).substring(0, 500));
    return null;
  }

  console.log('writeToSmartSheet: category=', category, 'candidateId=', candidateId, 'outputStr=', outputStr.substring(0, 200));

  // 解析输出
  const parsed = parseWorkflowOutput(category, outputStr);
  console.log('writeToSmartSheet: 解析结果=', JSON.stringify(parsed));

  // 获取已有字段列表，只写入存在的字段
  const existingFields = await getSmartSheetFieldTitles();
  const values = toSmartSheetValues(parsed, null, existingFields); // candidateId 已在创建时写入

  // 添加原始输出到对应字段（仅当字段存在时）
  if (category === 'resume' && existingFields.has('简历原始输出')) {
    values.简历原始输出 = [{ type: 'text', text: outputStr }];
  } else if (category === 'chat-screenshot' && existingFields.has('对话原始输出')) {
    values.对话原始输出 = [{ type: 'text', text: outputStr }];
  } else if (category === 'interview-record' && existingFields.has('面试原始输出')) {
    values.面试原始输出 = [{ type: 'text', text: outputStr }];
  } else {
    console.log(`原始输出字段不存在或分类不匹配, category=${category}`);
  }

  // 如果解析出了候选人姓名且与本地候选人不同，也更新姓名
  const candidates = readCandidates();
  const candidate = candidates.find((c) => c.id === candidateId);
  if (parsed.候选人姓名 && candidate) {
    values.候选人姓名 = [{ type: 'text', text: parsed.候选人姓名 }];
  }

  console.log('writeToSmartSheet: 准备写入 values=', JSON.stringify(values).substring(0, 500));

  // 查找智能表中的记录
  const existingRecord = await findRecordByCandidateId(candidateId);
  if (existingRecord) {
    // 更新记录
    console.log('writeToSmartSheet: 找到已有记录, recordID=', existingRecord.recordID, '执行更新');
    const result = await updateSmartSheetRecord(existingRecord.recordID, values);
    console.log('writeToSmartSheet: 更新结果=', JSON.stringify(result).substring(0, 300));
    return { action: 'update', recordID: existingRecord.recordID, result };
  } else {
    // 新增记录（理论上不应发生，因为创建候选人时已创建记录）
    console.log('writeToSmartSheet: 未找到已有记录, 执行新增');
    values.candidateId = [{ type: 'text', text: candidateId }];
    const result = await addSmartSheetRecord(values);
    console.log('writeToSmartSheet: 新增结果=', JSON.stringify(result).substring(0, 300));
    return { action: 'add', result };
  }
}

// 单文件上传（带分类）
app.post('/api/upload/:category', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: '未选择文件' });
  }
  const category = req.params.category;
  const candidateId = req.body.candidateId || null;
  const filePath = req.file.path;
  const fixedOriginalName = fixFilenameEncoding(req.file.originalname);
  const fileUrl = `${req.protocol}://${req.get('host')}/uploads/${category}/${req.file.filename}`;

  const result = {
    originalName: fixedOriginalName,
    filename: req.file.filename,
    category,
    size: req.file.size,
    mimetype: req.file.mimetype,
    url: fileUrl,
  };

  // 简历上传：先上传到 Coze 获取 file_id，再调用简历解析工作流（传file_id）
  // 对话截图上传：先上传到 Coze 获取 file_id，再调用对话分析工作流（传file_id）
  let cozeFileInfo = null;
  let workflowResult = null;
  let sheetResult = null;
  if (category === 'resume') {
    cozeFileInfo = await uploadFileToCoze(filePath, fixedOriginalName);
    workflowResult = await runCozeWorkflow(COZE_RESUME_WORKFLOW_ID, {
      file: cozeFileInfo?.id ? JSON.stringify({ file_id: cozeFileInfo.id }) : '',
    });
  } else if (category === 'chat-screenshot') {
    cozeFileInfo = await uploadFileToCoze(filePath, fixedOriginalName);
    workflowResult = await runCozeWorkflow(COZE_CHAT_WORKFLOW_ID, {
      input: cozeFileInfo?.id ? JSON.stringify({ file_id: cozeFileInfo.id }) : '',
    });
  } else if (category === 'interview-record') {
    cozeFileInfo = await uploadFileToCoze(filePath, fixedOriginalName);
    workflowResult = await runCozeWorkflow(COZE_INTERVIEW_WORKFLOW_ID, {
      input: cozeFileInfo?.id ? JSON.stringify({ file_id: cozeFileInfo.id }) : '',
    });
  }

  // 工作流执行成功后，写入腾讯文档智能表
  if (candidateId && workflowResult?.code === 0) {
    try {
      sheetResult = await writeToSmartSheet(category, candidateId, workflowResult);
    } catch (err) {
      console.error('写入智能表失败:', err.message);
    }
  }

  res.json({
    success: true,
    message: '上传成功',
    data: result,
    cozeFile: cozeFileInfo,
    workflow: workflowResult,
    smartsheet: sheetResult,
  });
});

// 多文件上传（带分类，最多10个）
app.post('/api/upload/:category/multiple', upload.array('files', 10), async (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ success: false, message: '未选择文件' });
  }
  const category = req.params.category;
  const candidateId = req.body.candidateId || null;
  const files = req.files.map((f) => {
    const fixedName = fixFilenameEncoding(f.originalname);
    return {
      originalName: fixedName,
      filename: f.filename,
      category,
      size: f.size,
      mimetype: f.mimetype,
      url: `${req.protocol}://${req.get('host')}/uploads/${category}/${f.filename}`,
    };
  });

  // 简历/对话截图上传：先逐个上传到 Coze 获取 file_id，再调用工作流
  let cozeFileInfos = null;
  let workflowResult = null;
  let sheetResult = null;
  if (category === 'resume') {
    cozeFileInfos = [];
    const fileIds = [];
    for (const f of req.files) {
      const cozeInfo = await uploadFileToCoze(f.path, fixFilenameEncoding(f.originalname));
      if (cozeInfo?.id) {
        fileIds.push(cozeInfo.id);
        cozeFileInfos.push(cozeInfo);
      }
    }
    workflowResult = await runCozeWorkflow(COZE_RESUME_WORKFLOW_ID, {
      file: fileIds.length > 0
        ? JSON.stringify({ file_id: fileIds[0] })
        : '',
    });
  } else if (category === 'chat-screenshot') {
    cozeFileInfos = [];
    const fileIds = [];
    for (const f of req.files) {
      const cozeInfo = await uploadFileToCoze(f.path, fixFilenameEncoding(f.originalname));
      if (cozeInfo?.id) {
        fileIds.push(cozeInfo.id);
        cozeFileInfos.push(cozeInfo);
      }
    }
    workflowResult = await runCozeWorkflow(COZE_CHAT_WORKFLOW_ID, {
      input: fileIds.length > 0
        ? JSON.stringify({ file_id: fileIds[0] })
        : '',
    });
  } else if (category === 'interview-record') {
    cozeFileInfos = [];
    const fileIds = [];
    for (const f of req.files) {
      const cozeInfo = await uploadFileToCoze(f.path, fixFilenameEncoding(f.originalname));
      if (cozeInfo?.id) {
        fileIds.push(cozeInfo.id);
        cozeFileInfos.push(cozeInfo);
      }
    }
    workflowResult = await runCozeWorkflow(COZE_INTERVIEW_WORKFLOW_ID, {
      input: fileIds.length > 0
        ? JSON.stringify({ file_id: fileIds[0] })
        : '',
    });
  }

  // 工作流执行成功后，写入腾讯文档智能表
  if (candidateId && workflowResult?.code === 0) {
    try {
      sheetResult = await writeToSmartSheet(category, candidateId, workflowResult);
    } catch (err) {
      console.error('写入智能表失败:', err.message);
    }
  }

  res.json({
    success: true,
    message: '上传成功',
    data: files,
    cozeFiles: cozeFileInfos,
    workflow: workflowResult,
    smartsheet: sheetResult,
  });
});

// 获取所有分类的文件列表
app.get('/api/files', (req, res) => {
  const result = {};
  CATEGORIES.forEach((cat) => {
    const catDir = path.join(uploadBaseDir, cat);
    let files = [];
    try {
      files = fs.readdirSync(catDir).filter((f) => !f.startsWith('.'));
    } catch {
      files = [];
    }
    result[cat] = files.map((f) => {
      const stat = fs.statSync(path.join(catDir, f));
      return {
        filename: f,
        category: cat,
        size: stat.size,
        uploadTime: stat.mtime,
        url: `${req.protocol}://${req.get('host')}/uploads/${cat}/${f}`,
      };
    }).sort((a, b) => new Date(b.uploadTime) - new Date(a.uploadTime));
  });
  res.json({ success: true, data: result });
});

// 获取指定分类的文件列表
app.get('/api/files/:category', (req, res) => {
  const category = req.params.category;
  if (!CATEGORIES.includes(category)) {
    return res.status(400).json({ success: false, message: '无效的分类' });
  }
  const catDir = path.join(uploadBaseDir, category);
  fs.readdir(catDir, (err, files) => {
    if (err) {
      return res.json({ success: true, data: [] });
    }
    const fileList = files
      .filter((f) => !f.startsWith('.'))
      .map((f) => {
        const stat = fs.statSync(path.join(catDir, f));
        return {
          filename: f,
          category,
          size: stat.size,
          uploadTime: stat.mtime,
          url: `${req.protocol}://${req.get('host')}/uploads/${category}/${f}`,
        };
      })
      .sort((a, b) => new Date(b.uploadTime) - new Date(a.uploadTime));
    res.json({ success: true, data: fileList });
  });
});

// 删除文件（带分类）
app.delete('/api/files/:category/:filename', (req, res) => {
  const { category } = req.params;
  const filename = decodeURIComponent(req.params.filename);
  if (!CATEGORIES.includes(category)) {
    return res.status(400).json({ success: false, message: '无效的分类' });
  }
  const filePath = path.join(uploadBaseDir, category, filename);
  console.log('删除请求:', filePath);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ success: false, message: '文件不存在' });
  }
  fs.unlink(filePath, (err) => {
    if (err) {
      return res.status(500).json({ success: false, message: '删除失败' });
    }
    res.json({ success: true, message: '删除成功' });
  });
});

app.listen(PORT, () => {
  console.log(`🚀 后端服务已启动: http://localhost:${PORT}`);
});
