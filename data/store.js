const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data_files');
const DATA_FILE = path.join(DATA_DIR, 'incident-data.json');

const INCIDENT_TYPES = {
  COLLISION: 'collision',
  GROUNDING: 'grounding',
  FIRE: 'fire',
  FLOODING: 'flooding',
  MAN_OVERBOARD: 'man_overboard',
  MACHINERY_FAILURE: 'machinery_failure',
  POLLUTION: 'pollution',
  PIRACY: 'piracy',
  OTHER: 'other'
};

const INCIDENT_LEVELS = {
  MINOR: 'minor',
  MODERATE: 'moderate',
  SERIOUS: 'serious',
  CRITICAL: 'critical',
  CATASTROPHIC: 'catastrophic'
};

const INCIDENT_STATUS = {
  REPORTED: 'reported',
  CONFIRMED: 'confirmed',
  RESPONDING: 'responding',
  MITIGATED: 'mitigated',
  RESOLVED: 'resolved',
  CLOSED: 'closed',
  ARCHIVED: 'archived'
};

const TASK_STATUS = {
  PENDING: 'pending',
  ASSIGNED: 'assigned',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled'
};

const RESOURCE_TYPES = {
  TUG: 'tug',
  MEDICAL: 'medical',
  FIRE_BRIGADE: 'fire_brigade',
  COAST_GUARD: 'coast_guard',
  SALVAGE: 'salvage',
  POLLUTION_CONTROL: 'pollution_control',
  HELICOPTER: 'helicopter'
};

const RESOURCE_STATUS = {
  REQUESTED: 'requested',
  APPROVED: 'approved',
  DISPATCHED: 'dispatched',
  ARRIVED: 'arrived',
  IN_USE: 'in_use',
  RELEASED: 'released',
  DENIED: 'denied'
};

const NOTIFICATION_TYPES = {
  LEVEL_UPGRADE: 'level_upgrade',
  PORT_RESTRICTION: 'port_restriction',
  TASK_ASSIGNED: 'task_assigned',
  RESOURCE_UPDATE: 'resource_update',
  INCIDENT_UPDATE: 'incident_update',
  RECEIPT_CONFIRM: 'receipt_confirm'
};

const PORT_RESTRICTION_TYPES = {
  FULL_CLOSURE: 'full_closure',
  PARTIAL_CLOSURE: 'partial_closure',
  SPEED_RESTRICTION: 'speed_restriction',
  NAVIGATION_WARNING: 'navigation_warning'
};

let incidents = [];
let tasks = [];
let resources = [];
let notifications = [];
let timelines = [];

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadData() {
  ensureDataDir();
  if (fs.existsSync(DATA_FILE)) {
    try {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const data = JSON.parse(raw);
      incidents = data.incidents || [];
      tasks = data.tasks || [];
      resources = data.resources || [];
      notifications = data.notifications || [];
      timelines = data.timelines || [];
      console.log(`数据加载成功: ${incidents.length} 条事件, ${tasks.length} 条任务, ${timelines.length} 条时间线`);
    } catch (err) {
      console.error('数据文件解析失败，使用空数据:', err.message);
      incidents = [];
      tasks = [];
      resources = [];
      notifications = [];
      timelines = [];
    }
  } else {
    console.log('数据文件不存在，使用空数据初始化');
  }
}

let saveTimer = null;
function saveData() {
  if (saveTimer) {
    clearTimeout(saveTimer);
  }
  saveTimer = setTimeout(() => {
    ensureDataDir();
    const data = {
      incidents,
      tasks,
      resources,
      notifications,
      timelines,
      savedAt: new Date().toISOString()
    };
    try {
      fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
      saveTimer = null;
    } catch (err) {
      console.error('数据保存失败:', err.message);
    }
  }, 100);
}

function generateId() {
  return uuidv4();
}

function getNow() {
  return new Date().toISOString();
}

function addTimelineEntry(incidentId, type, description, operator, data = {}) {
  const entry = {
    id: generateId(),
    incidentId,
    type,
    description,
    operator,
    data,
    timestamp: getNow()
  };
  timelines.push(entry);
  saveData();
  return entry;
}

function getTimelineByIncidentId(incidentId) {
  return timelines
    .filter(t => t.incidentId === incidentId)
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
}

loadData();

module.exports = {
  INCIDENT_TYPES,
  INCIDENT_LEVELS,
  INCIDENT_STATUS,
  TASK_STATUS,
  RESOURCE_TYPES,
  RESOURCE_STATUS,
  NOTIFICATION_TYPES,
  PORT_RESTRICTION_TYPES,
  incidents,
  tasks,
  resources,
  notifications,
  timelines,
  generateId,
  getNow,
  addTimelineEntry,
  getTimelineByIncidentId,
  saveData
};
