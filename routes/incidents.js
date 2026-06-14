const express = require('express');
const router = express.Router();
const {
  INCIDENT_TYPES,
  INCIDENT_LEVELS,
  INCIDENT_STATUS,
  incidents,
  generateId,
  getNow,
  addTimelineEntry,
  getTimelineByIncidentId,
  saveData
} = require('../data/store');
const { parsePagination, paginateArray, validateLocation } = require('../utils/pagination');

function findIncidentById(id) {
  return incidents.find(i => i.id === id);
}

function validateIncidentData(data) {
  const errors = [];
  if (!data.type || !Object.values(INCIDENT_TYPES).includes(data.type)) {
    errors.push('事件类型无效');
  }
  if (!data.title || data.title.trim().length === 0) {
    errors.push('事件标题不能为空');
  }
  const locCheck = validateLocation(data.location);
  if (!locCheck.valid) {
    errors.push(...locCheck.errors);
  }
  if (data.level && !Object.values(INCIDENT_LEVELS).includes(data.level)) {
    errors.push('事件等级无效');
  }
  return errors;
}

router.post('/', (req, res) => {
  const errors = validateIncidentData(req.body);
  if (errors.length > 0) {
    return res.status(400).json({ code: 400, message: '参数错误', errors });
  }

  const {
    type,
    title,
    description = '',
    location,
    waterArea = '',
    level = INCIDENT_LEVELS.MODERATE,
    reporter,
    shipInfo = null,
    voyageInfo = null,
    injuries = [],
    collisionInfo = null,
    groundingInfo = null
  } = req.body;

  const incident = {
    id: generateId(),
    type,
    title,
    description,
    location: {
      lat: location.lat,
      lng: location.lng,
      address: location.address || '',
      waterArea: waterArea || location.waterArea || ''
    },
    waterArea: waterArea || location.waterArea || '',
    level,
    status: INCIDENT_STATUS.REPORTED,
    reporter: reporter || { name: '系统上报', role: 'system' },
    shipInfo,
    voyageInfo,
    injuries: Array.isArray(injuries) ? injuries : [],
    collisionInfo,
    groundingInfo,
    portRestriction: null,
    photos: [],
    responsiblePerson: null,
    firstResponseTime: null,
    resolvedTime: null,
    closedTime: null,
    createdAt: getNow(),
    updatedAt: getNow()
  };

  incidents.push(incident);
  saveData();

  addTimelineEntry(
    incident.id,
    'incident_reported',
    `事件已上报: ${title}`,
    reporter ? reporter.name : 'system',
    { type, level }
  );

  res.status(201).json({
    code: 201,
    message: '事件登记成功',
    data: incident
  });
});

router.get('/', (req, res) => {
  const {
    type,
    level,
    status,
    waterArea,
    keyword,
    startDate,
    endDate,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;

  const { page, pageSize, errors: pageErrors } = parsePagination(req.query.page, req.query.pageSize);

  let filtered = [...incidents];

  if (type) {
    filtered = filtered.filter(i => i.type === type);
  }
  if (level) {
    filtered = filtered.filter(i => i.level === level);
  }
  if (status) {
    filtered = filtered.filter(i => i.status === status);
  }
  if (waterArea) {
    filtered = filtered.filter(i =>
      i.waterArea && i.waterArea.includes(waterArea)
    );
  }
  if (keyword) {
    const kw = keyword.toLowerCase();
    filtered = filtered.filter(i =>
      i.title.toLowerCase().includes(kw) ||
      i.description.toLowerCase().includes(kw) ||
      (i.shipInfo && i.shipInfo.shipName && i.shipInfo.shipName.toLowerCase().includes(kw))
    );
  }
  if (startDate) {
    filtered = filtered.filter(i => new Date(i.createdAt) >= new Date(startDate));
  }
  if (endDate) {
    filtered = filtered.filter(i => new Date(i.createdAt) <= new Date(endDate));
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
  const incident = findIncidentById(req.params.id);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }
  res.json({ code: 200, message: '查询成功', data: incident });
});

router.put('/:id/location', (req, res) => {
  const incident = findIncidentById(req.params.id);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }

  const { location, operator } = req.body;
  const locCheck = validateLocation(location);
  if (!locCheck.valid) {
    return res.status(400).json({ code: 400, message: '位置信息有误', errors: locCheck.errors });
  }

  const oldLocation = { ...incident.location };
  incident.location = {
    lat: location.lat,
    lng: location.lng,
    address: location.address !== undefined ? location.address : incident.location.address,
    waterArea: location.waterArea !== undefined ? location.waterArea : incident.location.waterArea
  };
  if (location.waterArea !== undefined) {
    incident.waterArea = location.waterArea;
  }
  incident.updatedAt = getNow();
  saveData();

  addTimelineEntry(
    incident.id,
    'location_updated',
    '位置已更新',
    operator || 'system',
    { oldLocation, newLocation: incident.location }
  );

  res.json({ code: 200, message: '位置更新成功', data: incident });
});

router.put('/:id/level', (req, res) => {
  const incident = findIncidentById(req.params.id);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }

  const { level, reason, operator } = req.body;
  if (!level || !Object.values(INCIDENT_LEVELS).includes(level)) {
    return res.status(400).json({ code: 400, message: '事件等级无效' });
  }

  const oldLevel = incident.level;
  const isUpgrade = Object.values(INCIDENT_LEVELS).indexOf(level) >
                    Object.values(INCIDENT_LEVELS).indexOf(oldLevel);

  incident.level = level;
  incident.updatedAt = getNow();
  saveData();

  addTimelineEntry(
    incident.id,
    isUpgrade ? 'level_upgraded' : 'level_downgraded',
    `等级从 ${oldLevel} ${isUpgrade ? '升级' : '降级'} 为 ${level}`,
    operator || 'system',
    { oldLevel, newLevel: level, reason: reason || '' }
  );

  res.json({
    code: 200,
    message: isUpgrade ? '等级升级成功' : '等级调整成功',
    data: incident
  });
});

router.put('/:id/status', (req, res) => {
  const incident = findIncidentById(req.params.id);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }

  const { status, reason, operator } = req.body;
  if (!status || !Object.values(INCIDENT_STATUS).includes(status)) {
    return res.status(400).json({ code: 400, message: '状态无效' });
  }

  const oldStatus = incident.status;
  incident.status = status;
  incident.updatedAt = getNow();

  if (status === INCIDENT_STATUS.RESPONDING && !incident.firstResponseTime) {
    incident.firstResponseTime = getNow();
  }
  if (status === INCIDENT_STATUS.RESOLVED && !incident.resolvedTime) {
    incident.resolvedTime = getNow();
  }
  if (status === INCIDENT_STATUS.CLOSED) {
    incident.closedTime = getNow();
  }
  saveData();

  addTimelineEntry(
    incident.id,
    'status_changed',
    `状态从 ${oldStatus} 变更为 ${status}`,
    operator || 'system',
    { oldStatus, newStatus: status, reason: reason || '' }
  );

  res.json({ code: 200, message: '状态更新成功', data: incident });
});

router.put('/:id/ship-voyage', (req, res) => {
  const incident = findIncidentById(req.params.id);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }

  const { shipInfo, voyageInfo, operator } = req.body;

  if (shipInfo) {
    incident.shipInfo = { ...incident.shipInfo, ...shipInfo };
  }
  if (voyageInfo) {
    incident.voyageInfo = { ...incident.voyageInfo, ...voyageInfo };
  }
  incident.updatedAt = getNow();
  saveData();

  addTimelineEntry(
    incident.id,
    'ship_voyage_updated',
    '船舶航次信息已更新',
    operator || 'system',
    { shipInfo: incident.shipInfo, voyageInfo: incident.voyageInfo }
  );

  res.json({ code: 200, message: '船舶航次信息更新成功', data: incident });
});

router.post('/:id/injuries', (req, res) => {
  const incident = findIncidentById(req.params.id);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }

  const { injuries, operator } = req.body;
  if (!Array.isArray(injuries) || injuries.length === 0) {
    return res.status(400).json({ code: 400, message: '伤情信息无效' });
  }

  const newInjuries = injuries.map(injury => ({
    id: generateId(),
    name: injury.name || '',
    gender: injury.gender || '',
    age: injury.age || null,
    severity: injury.severity || 'minor',
    injuryType: injury.injuryType || '',
    description: injury.description || '',
    location: injury.location || '',
    treatment: injury.treatment || '',
    reportedAt: getNow()
  }));

  incident.injuries = [...incident.injuries, ...newInjuries];
  incident.updatedAt = getNow();
  saveData();

  addTimelineEntry(
    incident.id,
    'injuries_reported',
    `新增 ${newInjuries.length} 条人员伤情记录`,
    operator || 'system',
    { count: newInjuries.length, injuries: newInjuries }
  );

  res.status(201).json({
    code: 201,
    message: '人员伤情记录成功',
    data: { injuries: newInjuries }
  });
});

router.get('/:id/injuries', (req, res) => {
  const incident = findIncidentById(req.params.id);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }

  res.json({
    code: 200,
    message: '查询成功',
    data: { injuries: incident.injuries || [] }
  });
});

router.put('/:id/port-restriction', (req, res) => {
  const incident = findIncidentById(req.params.id);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }

  const { restriction, operator } = req.body;
  if (!restriction || !restriction.type) {
    return res.status(400).json({ code: 400, message: '港口限制信息不完整' });
  }

  incident.portRestriction = {
    ...restriction,
    updatedAt: getNow(),
    updatedBy: operator || 'system'
  };
  incident.updatedAt = getNow();
  saveData();

  addTimelineEntry(
    incident.id,
    'port_restriction_updated',
    `港口限制已同步: ${restriction.type}`,
    operator || 'system',
    { restriction: incident.portRestriction }
  );

  res.json({
    code: 200,
    message: '港口限制同步成功',
    data: incident.portRestriction
  });
});

router.post('/:id/photos', (req, res) => {
  const incident = findIncidentById(req.params.id);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }

  const { photos, operator } = req.body;
  if (!Array.isArray(photos) || photos.length === 0) {
    return res.status(400).json({ code: 400, message: '照片数据无效' });
  }

  const newPhotos = photos.map(photo => ({
    id: generateId(),
    url: photo.url || '',
    base64: photo.base64 || '',
    description: photo.description || '',
    takenBy: photo.takenBy || operator || 'unknown',
    takenAt: photo.takenAt || getNow(),
    uploadedAt: getNow()
  }));

  incident.photos = [...incident.photos, ...newPhotos];
  incident.updatedAt = getNow();
  saveData();

  addTimelineEntry(
    incident.id,
    'photos_uploaded',
    `上传 ${newPhotos.length} 张处置照片`,
    operator || 'system',
    { count: newPhotos.length }
  );

  res.status(201).json({
    code: 201,
    message: '照片上传成功',
    data: { photos: newPhotos }
  });
});

router.put('/:id/responsible-person', (req, res) => {
  const incident = findIncidentById(req.params.id);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }

  const { person, operator } = req.body;
  if (!person || !person.name) {
    return res.status(400).json({ code: 400, message: '责任人信息不完整' });
  }

  incident.responsiblePerson = {
    name: person.name,
    role: person.role || '',
    phone: person.phone || '',
    organization: person.organization || '',
    assignedAt: getNow(),
    assignedBy: operator || 'system'
  };
  incident.updatedAt = getNow();
  saveData();

  addTimelineEntry(
    incident.id,
    'responsible_person_assigned',
    `责任人已分派: ${person.name}`,
    operator || 'system',
    { person: incident.responsiblePerson }
  );

  res.json({
    code: 200,
    message: '责任人分派成功',
    data: incident.responsiblePerson
  });
});

router.get('/:id/timeline', (req, res) => {
  const incident = findIncidentById(req.params.id);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }

  const timeline = getTimelineByIncidentId(req.params.id);

  res.json({
    code: 200,
    message: '查询成功',
    data: { timeline }
  });
});

router.post('/:id/close', (req, res) => {
  const incident = findIncidentById(req.params.id);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }

  const { closeReason, operator } = req.body;

  incident.status = INCIDENT_STATUS.CLOSED;
  incident.closedTime = getNow();
  incident.updatedAt = getNow();
  saveData();

  addTimelineEntry(
    incident.id,
    'incident_closed',
    `事件已关闭: ${closeReason || '处置完成'}`,
    operator || 'system',
    { closeReason: closeReason || '' }
  );

  res.json({ code: 200, message: '事件关闭成功', data: incident });
});

router.post('/:id/review', (req, res) => {
  const incident = findIncidentById(req.params.id);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }

  const { summary, lessons, improvements, operator } = req.body;

  const review = {
    id: generateId(),
    summary: summary || '',
    lessons: Array.isArray(lessons) ? lessons : [],
    improvements: Array.isArray(improvements) ? improvements : [],
    reviewedBy: operator || 'system',
    reviewedAt: getNow()
  };

  incident.review = review;
  incident.status = INCIDENT_STATUS.ARCHIVED;
  incident.updatedAt = getNow();
  saveData();

  addTimelineEntry(
    incident.id,
    'review_completed',
    '复盘归档完成',
    operator || 'system',
    { review }
  );

  res.status(201).json({
    code: 201,
    message: '复盘归档成功',
    data: { review }
  });
});

router.get('/:id/review', (req, res) => {
  const incident = findIncidentById(req.params.id);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }

  if (!incident.review) {
    return res.status(404).json({ code: 404, message: '尚未生成复盘摘要' });
  }

  res.json({
    code: 200,
    message: '查询成功',
    data: { review: incident.review }
  });
});

router.get('/:id/review/generate', (req, res) => {
  const incident = findIncidentById(req.params.id);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }

  const timeline = getTimelineByIncidentId(req.params.id);
  const responseDuration = incident.firstResponseTime
    ? Math.round((new Date(incident.firstResponseTime) - new Date(incident.createdAt)) / 1000)
    : null;
  const totalDuration = incident.closedTime
    ? Math.round((new Date(incident.closedTime) - new Date(incident.createdAt)) / 1000)
    : null;

  const autoSummary = {
    incidentTitle: incident.title,
    incidentType: incident.type,
    incidentLevel: incident.level,
    location: incident.location,
    duration: {
      responseSeconds: responseDuration,
      totalSeconds: totalDuration
    },
    timelineCount: timeline.length,
    injuriesCount: incident.injuries ? incident.injuries.length : 0,
    photosCount: incident.photos ? incident.photos.length : 0
  };

  res.json({
    code: 200,
    message: '复盘摘要生成成功',
    data: { summary: autoSummary }
  });
});

module.exports = router;
