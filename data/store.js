const { v4: uuidv4 } = require('uuid');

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
  return entry;
}

function getTimelineByIncidentId(incidentId) {
  return timelines
    .filter(t => t.incidentId === incidentId)
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
}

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
  getTimelineByIncidentId
};
