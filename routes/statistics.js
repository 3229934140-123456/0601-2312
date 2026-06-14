const express = require('express');
const router = express.Router();
const {
  INCIDENT_TYPES,
  INCIDENT_LEVELS,
  INCIDENT_STATUS,
  incidents,
  tasks,
  resources
} = require('../data/store');
const { parsePagination, paginateArray } = require('../utils/pagination');

router.get('/overview', (req, res) => {
  const total = incidents.length;
  const active = incidents.filter(i =>
    i.status !== INCIDENT_STATUS.CLOSED && i.status !== INCIDENT_STATUS.ARCHIVED
  ).length;
  const closed = incidents.filter(i =>
    i.status === INCIDENT_STATUS.CLOSED || i.status === INCIDENT_STATUS.ARCHIVED
  ).length;
  const critical = incidents.filter(i =>
    i.level === INCIDENT_LEVELS.CRITICAL || i.level === INCIDENT_LEVELS.CATASTROPHIC
  ).length;

  const openTasks = tasks.filter(t =>
    t.status === 'pending' || t.status === 'assigned' || t.status === 'in_progress'
  ).length;
  const pendingResources = resources.filter(r =>
    r.status === 'requested' || r.status === 'approved' || r.status === 'dispatched'
  ).length;

  res.json({
    code: 200,
    message: '查询成功',
    data: {
      totalIncidents: total,
      activeIncidents: active,
      closedIncidents: closed,
      criticalIncidents: critical,
      openTasks,
      pendingResources
    }
  });
});

router.get('/response-time', (req, res) => {
  const { startDate, endDate, type, level, waterArea } = req.query;

  let filtered = incidents.filter(i => i.firstResponseTime);

  if (startDate) {
    filtered = filtered.filter(i => new Date(i.createdAt) >= new Date(startDate));
  }
  if (endDate) {
    filtered = filtered.filter(i => new Date(i.createdAt) <= new Date(endDate));
  }
  if (type) {
    filtered = filtered.filter(i => i.type === type);
  }
  if (level) {
    filtered = filtered.filter(i => i.level === level);
  }
  if (waterArea) {
    filtered = filtered.filter(i =>
      i.waterArea && i.waterArea.includes(waterArea)
    );
  }

  const responseTimes = filtered.map(i => ({
    incidentId: i.id,
    title: i.title,
    type: i.type,
    level: i.level,
    waterArea: i.waterArea,
    createdAt: i.createdAt,
    firstResponseTime: i.firstResponseTime,
    responseSeconds: Math.round(
      (new Date(i.firstResponseTime) - new Date(i.createdAt)) / 1000
    )
  }));

  const totalCount = responseTimes.length;
  const totalSeconds = responseTimes.reduce((sum, r) => sum + r.responseSeconds, 0);
  const avgSeconds = totalCount > 0 ? Math.round(totalSeconds / totalCount) : 0;
  const minSeconds = totalCount > 0 ? Math.min(...responseTimes.map(r => r.responseSeconds)) : 0;
  const maxSeconds = totalCount > 0 ? Math.max(...responseTimes.map(r => r.responseSeconds)) : 0;

  const sorted = [...responseTimes].sort((a, b) => a.responseSeconds - b.responseSeconds);
  const medianSeconds = totalCount > 0
    ? sorted[Math.floor(totalCount / 2)].responseSeconds
    : 0;

  res.json({
    code: 200,
    message: '查询成功',
    data: {
      totalCount,
      avgSeconds,
      minSeconds,
      maxSeconds,
      medianSeconds,
      details: responseTimes
    }
  });
});

router.get('/incidents/by-type', (req, res) => {
  const { startDate, endDate, waterArea } = req.query;

  let filtered = [...incidents];

  if (startDate) {
    filtered = filtered.filter(i => new Date(i.createdAt) >= new Date(startDate));
  }
  if (endDate) {
    filtered = filtered.filter(i => new Date(i.createdAt) <= new Date(endDate));
  }
  if (waterArea) {
    filtered = filtered.filter(i =>
      i.waterArea && i.waterArea.includes(waterArea)
    );
  }

  const stats = {};
  Object.values(INCIDENT_TYPES).forEach(type => {
    stats[type] = filtered.filter(i => i.type === type).length;
  });

  res.json({
    code: 200,
    message: '查询成功',
    data: stats
  });
});

router.get('/incidents/by-level', (req, res) => {
  const { startDate, endDate, waterArea, type } = req.query;

  let filtered = [...incidents];

  if (startDate) {
    filtered = filtered.filter(i => new Date(i.createdAt) >= new Date(startDate));
  }
  if (endDate) {
    filtered = filtered.filter(i => new Date(i.createdAt) <= new Date(endDate));
  }
  if (waterArea) {
    filtered = filtered.filter(i =>
      i.waterArea && i.waterArea.includes(waterArea)
    );
  }
  if (type) {
    filtered = filtered.filter(i => i.type === type);
  }

  const stats = {};
  Object.values(INCIDENT_LEVELS).forEach(level => {
    stats[level] = filtered.filter(i => i.level === level).length;
  });

  res.json({
    code: 200,
    message: '查询成功',
    data: stats
  });
});

router.get('/incidents/by-status', (req, res) => {
  const { startDate, endDate, waterArea, type } = req.query;

  let filtered = [...incidents];

  if (startDate) {
    filtered = filtered.filter(i => new Date(i.createdAt) >= new Date(startDate));
  }
  if (endDate) {
    filtered = filtered.filter(i => new Date(i.createdAt) <= new Date(endDate));
  }
  if (waterArea) {
    filtered = filtered.filter(i =>
      i.waterArea && i.waterArea.includes(waterArea)
    );
  }
  if (type) {
    filtered = filtered.filter(i => i.type === type);
  }

  const stats = {};
  Object.values(INCIDENT_STATUS).forEach(status => {
    stats[status] = filtered.filter(i => i.status === status).length;
  });

  res.json({
    code: 200,
    message: '查询成功',
    data: stats
  });
});

router.get('/incidents/by-water-area', (req, res) => {
  const { startDate, endDate, type, level } = req.query;

  let filtered = [...incidents];

  if (startDate) {
    filtered = filtered.filter(i => new Date(i.createdAt) >= new Date(startDate));
  }
  if (endDate) {
    filtered = filtered.filter(i => new Date(i.createdAt) <= new Date(endDate));
  }
  if (type) {
    filtered = filtered.filter(i => i.type === type);
  }
  if (level) {
    filtered = filtered.filter(i => i.level === level);
  }

  const waterAreaMap = {};
  filtered.forEach(i => {
    const wa = i.waterArea || '未指定';
    if (!waterAreaMap[wa]) {
      waterAreaMap[wa] = { total: 0, active: 0, closed: 0 };
    }
    waterAreaMap[wa].total++;
    if (i.status === INCIDENT_STATUS.CLOSED || i.status === INCIDENT_STATUS.ARCHIVED) {
      waterAreaMap[wa].closed++;
    } else {
      waterAreaMap[wa].active++;
    }
  });

  const result = Object.entries(waterAreaMap).map(([name, stats]) => ({
    waterArea: name,
    ...stats
  })).sort((a, b) => b.total - a.total);

  res.json({
    code: 200,
    message: '查询成功',
    data: result
  });
});

router.get('/risk/water-areas', (req, res) => {
  const { startDate, endDate, minLevel } = req.query;

  let filtered = [...incidents];

  if (startDate) {
    filtered = filtered.filter(i => new Date(i.createdAt) >= new Date(startDate));
  }
  if (endDate) {
    filtered = filtered.filter(i => new Date(i.createdAt) <= new Date(endDate));
  }
  if (minLevel) {
    const levelOrder = Object.values(INCIDENT_LEVELS);
    const minIndex = levelOrder.indexOf(minLevel);
    if (minIndex >= 0) {
      filtered = filtered.filter(i =>
        levelOrder.indexOf(i.level) >= minIndex
      );
    }
  }

  const riskMap = {};
  const levelWeight = {
    [INCIDENT_LEVELS.MINOR]: 1,
    [INCIDENT_LEVELS.MODERATE]: 2,
    [INCIDENT_LEVELS.SERIOUS]: 4,
    [INCIDENT_LEVELS.CRITICAL]: 8,
    [INCIDENT_LEVELS.CATASTROPHIC]: 16
  };

  filtered.forEach(i => {
    const wa = i.waterArea || '未指定';
    if (!riskMap[wa]) {
      riskMap[wa] = {
        waterArea: wa,
        totalIncidents: 0,
        riskScore: 0,
        highRiskCount: 0,
        activeIncidents: 0,
        latestIncident: null
      };
    }
    riskMap[wa].totalIncidents++;
    riskMap[wa].riskScore += levelWeight[i.level] || 1;

    if (i.level === INCIDENT_LEVELS.CRITICAL || i.level === INCIDENT_LEVELS.CATASTROPHIC) {
      riskMap[wa].highRiskCount++;
    }

    if (i.status !== INCIDENT_STATUS.CLOSED && i.status !== INCIDENT_STATUS.ARCHIVED) {
      riskMap[wa].activeIncidents++;
    }

    if (!riskMap[wa].latestIncident ||
        new Date(i.createdAt) > new Date(riskMap[wa].latestIncident)) {
      riskMap[wa].latestIncident = i.createdAt;
    }
  });

  const result = Object.values(riskMap)
    .sort((a, b) => b.riskScore - a.riskScore)
    .map(r => ({
      ...r,
      riskLevel: r.riskScore >= 20 ? 'very_high' :
                 r.riskScore >= 10 ? 'high' :
                 r.riskScore >= 5 ? 'medium' : 'low'
    }));

  res.json({
    code: 200,
    message: '查询成功',
    data: result
  });
});

router.get('/trend/daily', (req, res) => {
  const { startDate, endDate, type, waterArea } = req.query;

  let filtered = [...incidents];

  if (startDate) {
    filtered = filtered.filter(i => new Date(i.createdAt) >= new Date(startDate));
  }
  if (endDate) {
    filtered = filtered.filter(i => new Date(i.createdAt) <= new Date(endDate));
  }
  if (type) {
    filtered = filtered.filter(i => i.type === type);
  }
  if (waterArea) {
    filtered = filtered.filter(i =>
      i.waterArea && i.waterArea.includes(waterArea)
    );
  }

  const dailyMap = {};
  filtered.forEach(i => {
    const date = i.createdAt.substring(0, 10);
    if (!dailyMap[date]) {
      dailyMap[date] = { date, total: 0, byType: {} };
    }
    dailyMap[date].total++;
    dailyMap[date].byType[i.type] = (dailyMap[date].byType[i.type] || 0) + 1;
  });

  const result = Object.values(dailyMap)
    .sort((a, b) => a.date.localeCompare(b.date));

  res.json({
    code: 200,
    message: '查询成功',
    data: result
  });
});

router.get('/history', (req, res) => {
  const {
    keyword,
    type,
    level,
    waterArea,
    startDate,
    endDate,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;

  const { page, pageSize, errors: pageErrors } = parsePagination(req.query.page, req.query.pageSize);

  let filtered = incidents.filter(i =>
    i.status === INCIDENT_STATUS.CLOSED || i.status === INCIDENT_STATUS.ARCHIVED
  );

  if (keyword) {
    const kw = keyword.toLowerCase();
    filtered = filtered.filter(i =>
      i.title.toLowerCase().includes(kw) ||
      i.description.toLowerCase().includes(kw)
    );
  }
  if (type) {
    filtered = filtered.filter(i => i.type === type);
  }
  if (level) {
    filtered = filtered.filter(i => i.level === level);
  }
  if (waterArea) {
    filtered = filtered.filter(i =>
      i.waterArea && i.waterArea.includes(waterArea)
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

module.exports = router;
