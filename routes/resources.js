const express = require('express');
const router = express.Router();
const {
  RESOURCE_TYPES,
  RESOURCE_STATUS,
  resources,
  incidents,
  generateId,
  getNow,
  addTimelineEntry,
  saveData
} = require('../data/store');
const { parsePagination, paginateArray, validateLocation } = require('../utils/pagination');

function findResourceById(id) {
  return resources.find(r => r.id === id);
}

function findIncidentById(id) {
  return incidents.find(i => i.id === id);
}

router.post('/', (req, res) => {
  const {
    incidentId,
    type,
    title,
    description = '',
    quantity = 1,
    priority = 'medium',
    requestedBy,
    expectedArrivalTime,
    location,
    operator
  } = req.body;

  if (!incidentId) {
    return res.status(400).json({ code: 400, message: '事件ID不能为空' });
  }
  if (!type || !Object.values(RESOURCE_TYPES).includes(type)) {
    return res.status(400).json({ code: 400, message: '资源类型无效' });
  }
  if (!title || title.trim().length === 0) {
    return res.status(400).json({ code: 400, message: '资源请求标题不能为空' });
  }

  const incident = findIncidentById(incidentId);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '关联事件不存在' });
  }

  let resourceLocation = incident.location;
  if (location) {
    const locCheck = validateLocation(location);
    if (!locCheck.valid) {
      return res.status(400).json({ code: 400, message: '位置信息有误', errors: locCheck.errors });
    }
    resourceLocation = { ...location };
  }

  const resource = {
    id: generateId(),
    incidentId,
    type,
    title,
    description,
    quantity,
    priority,
    status: RESOURCE_STATUS.REQUESTED,
    requestedBy: requestedBy || operator || 'system',
    expectedArrivalTime: expectedArrivalTime || null,
    actualArrivalTime: null,
    location: resourceLocation,
    provider: null,
    releasedAt: null,
    createdAt: getNow(),
    updatedAt: getNow()
  };

  resources.push(resource);
  saveData();

  addTimelineEntry(
    incidentId,
    'resource_requested',
    `请求资源: ${title} (${type}, 数量: ${quantity})`,
    operator || 'system',
    { resourceId: resource.id, type, quantity }
  );

  res.status(201).json({
    code: 201,
    message: '资源请求成功',
    data: resource
  });
});

router.get('/', (req, res) => {
  const {
    incidentId,
    type,
    status,
    priority,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;

  const { page, pageSize, errors: pageErrors } = parsePagination(req.query.page, req.query.pageSize);

  let filtered = [...resources];

  if (incidentId) {
    filtered = filtered.filter(r => r.incidentId === incidentId);
  }
  if (type) {
    filtered = filtered.filter(r => r.type === type);
  }
  if (status) {
    filtered = filtered.filter(r => r.status === status);
  }
  if (priority) {
    filtered = filtered.filter(r => r.priority === priority);
  }

  filtered.sort((a, b) => {
    const aVal = a[sortBy];
    const bVal = b[sortBy];
    if (sortOrder === 'asc') {
      return new Date(aVal) - new Date(bVal);
    }
    return new Date(bVal) - new Date(aVal);
  });

  const paginated = paginateArray(filtered, page, pageSize);
  const responseData = { ...paginated };
  if (pageErrors && pageErrors.length > 0) {
    responseData.warnings = pageErrors;
  }

  res.json({
    code: 200,
    message: '查询成功',
    data: responseData
  });
});

router.get('/:id', (req, res) => {
  const resource = findResourceById(req.params.id);
  if (!resource) {
    return res.status(404).json({ code: 404, message: '资源请求不存在' });
  }
  res.json({ code: 200, message: '查询成功', data: resource });
});

router.put('/:id/status', (req, res) => {
  const resource = findResourceById(req.params.id);
  if (!resource) {
    return res.status(404).json({ code: 404, message: '资源请求不存在' });
  }

  const { status, remark, provider, operator } = req.body;
  if (!status || !Object.values(RESOURCE_STATUS).includes(status)) {
    return res.status(400).json({ code: 400, message: '资源状态无效' });
  }

  const oldStatus = resource.status;
  resource.status = status;
  resource.updatedAt = getNow();

  if (provider) {
    resource.provider = provider;
  }

  if (status === RESOURCE_STATUS.ARRIVED && !resource.actualArrivalTime) {
    resource.actualArrivalTime = getNow();
  }
  if (status === RESOURCE_STATUS.RELEASED) {
    resource.releasedAt = getNow();
  }
  saveData();

  addTimelineEntry(
    resource.incidentId,
    'resource_status_changed',
    `资源 "${resource.title}" 状态从 ${oldStatus} 变更为 ${status}`,
    operator || 'system',
    { resourceId: resource.id, oldStatus, newStatus: status, remark: remark || '' }
  );

  res.json({ code: 200, message: '资源状态更新成功', data: resource });
});

router.post('/tug', (req, res) => {
  const {
    incidentId,
    tugType = 'general',
    horsepower,
    quantity = 1,
    destination,
    requestedBy,
    operator
  } = req.body;

  if (!incidentId) {
    return res.status(400).json({ code: 400, message: '事件ID不能为空' });
  }

  const incident = findIncidentById(incidentId);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '关联事件不存在' });
  }

  let destLocation = incident.location;
  if (destination) {
    const locCheck = validateLocation(destination);
    if (!locCheck.valid) {
      return res.status(400).json({ code: 400, message: '目的地位置有误', errors: locCheck.errors });
    }
    destLocation = { ...destination };
  }

  const resource = {
    id: generateId(),
    incidentId,
    type: RESOURCE_TYPES.TUG,
    title: `拖轮请求 - ${tugType}`,
    description: `拖轮类型: ${tugType}, 马力: ${horsepower || '未指定'}`,
    quantity,
    priority: 'high',
    status: RESOURCE_STATUS.REQUESTED,
    requestedBy: requestedBy || operator || 'system',
    tugDetails: {
      tugType,
      horsepower: horsepower || null,
      destination: destLocation
    },
    location: incident.location,
    provider: null,
    createdAt: getNow(),
    updatedAt: getNow()
  };

  resources.push(resource);
  saveData();

  addTimelineEntry(
    incidentId,
    'tug_requested',
    `请求拖轮: ${tugType} (数量: ${quantity})`,
    operator || 'system',
    { resourceId: resource.id, tugType, quantity }
  );

  res.status(201).json({
    code: 201,
    message: '拖轮请求成功',
    data: resource
  });
});

router.post('/medical', (req, res) => {
  const {
    incidentId,
    medicalType = 'first_aid',
    personnelCount = 1,
    equipment = [],
    urgency = 'normal',
    requestedBy,
    operator
  } = req.body;

  if (!incidentId) {
    return res.status(400).json({ code: 400, message: '事件ID不能为空' });
  }

  const incident = findIncidentById(incidentId);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '关联事件不存在' });
  }

  const resource = {
    id: generateId(),
    incidentId,
    type: RESOURCE_TYPES.MEDICAL,
    title: `医疗资源请求 - ${medicalType}`,
    description: `医疗类型: ${medicalType}, 人员数量: ${personnelCount}`,
    quantity: personnelCount,
    priority: urgency === 'urgent' ? 'critical' : 'high',
    status: RESOURCE_STATUS.REQUESTED,
    requestedBy: requestedBy || operator || 'system',
    medicalDetails: {
      medicalType,
      personnelCount,
      equipment: Array.isArray(equipment) ? equipment : [],
      urgency
    },
    location: incident.location,
    provider: null,
    createdAt: getNow(),
    updatedAt: getNow()
  };

  resources.push(resource);
  saveData();

  addTimelineEntry(
    incidentId,
    'medical_requested',
    `请求医疗资源: ${medicalType} (人员: ${personnelCount}人)`,
    operator || 'system',
    { resourceId: resource.id, medicalType, personnelCount }
  );

  res.status(201).json({
    code: 201,
    message: '医疗资源请求成功',
    data: resource
  });
});

module.exports = router;
