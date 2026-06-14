# HR 记录上传系统

前后端分离的 HR 记录管理上传系统，支持简历、对话截图、面试记录的分类上传、AI 解析与自动写入腾讯文档智能表。
## 快速体验
域名http://175.178.86.184:8085
## 项目结构

```
HRrecord/
├── .env.example        # 环境变量模板（复制为 .env 后填写真实值）
├── .gitignore
├── backend/             # 后端 - Express + Multer
│   ├── server.js        # 服务入口
│   └── package.json
│
├── frontend/            # 前端 - React + Vite
│   ├── src/
│   │   ├── App.jsx      # 主组件
│   │   ├── App.css      # 样式
│   │   └── main.jsx     # 入口
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
│
└── README.md
```

## 快速启动

### 1. 配置环境变量

```bash
# 复制环境变量模板
cp .env.example .env

# 编辑 .env，填写你的 API 凭证
# 必填项：
#   COZE_API_TOKEN          - Coze 平台 API Token
#   COZE_RESUME_WORKFLOW_ID - 简历解析工作流 ID
#   COZE_CHAT_WORKFLOW_ID   - 对话截图分析工作流 ID
#   COZE_INTERVIEW_WORKFLOW_ID - 面试记录分析工作流 ID
#   TXDOC_FILE_ID           - 腾讯文档智能表文件 ID
#   TXDOC_SHEET_ID          - 腾讯文档智能表 Sheet ID
#   TXDOC_ACCESS_TOKEN      - 腾讯文档 Access Token
#   TXDOC_CLIENT_ID         - 腾讯文档 Client ID
#   TXDOC_OPEN_ID           - 腾讯文档 Open ID
```

### 2. 启动后端

```bash
cd backend
npm install
npm run dev
```

后端运行在 http://localhost:3001

### 3. 启动前端

```bash
cd frontend
npm install
npm run dev
```

前端运行在 http://localhost:5173

## 功能特性

- 候选人管理（创建、搜索选择）
- 三种文件分类上传：简历 / 对话截图 / 面试记录
- AI 自动解析（Coze 工作流）
- 自动写入腾讯文档智能表
- 拖拽上传 / 点击选择
- 多文件同时上传
- 上传进度显示
- 图片缩略图预览
- 文件类型图标

## API 接口

| 方法   | 路径                              | 说明           |
| ------ | --------------------------------- | -------------- |
| GET    | /api/candidates                   | 获取候选人列表 |
| POST   | /api/candidates                   | 创建候选人     |
| DELETE | /api/candidates/:id               | 删除候选人     |
| POST   | /api/upload/:category             | 单文件上传     |
| POST   | /api/upload/:category/multiple    | 多文件上传     |
| GET    | /api/files                        | 获取文件列表   |
| DELETE | /api/files/:category/:filename    | 删除文件       |
| GET    | /api/smartsheet/fields            | 获取智能表字段 |
| GET    | /api/smartsheet/records           | 获取智能表记录 |
