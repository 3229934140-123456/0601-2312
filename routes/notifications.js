const express = require('express');
const router = express.Router();
const {
  NOTIFICATION_TYPES,
  notifications,
  incidents,
  generateId,
  getNow,
  addTimelineEntry
} = require('../data/store');

function findNotificationById(id) {
  return notifications.find(n => n.id === id);
}

function findIncidentById(id) {
  return incidents.find(i => i.id === id);
}

router.post('/', (req, res) => {
  const {
    incidentId,
    type,
    title,
    content = '',
    recipients = [],
    priority = 'normal',
    operator
  } = req.body;

  if (!type || !Object.values(NOTIFICATION_TYPES).includes(type)) {
    return res.status(400).json({ code: 400, message: '通知类型无效' });
  }
  if (!title || title.trim().length === 0) {
    return res.status(400).json({ code: 400, message: '通知标题不能为空' });
  }

  const notification = {
    id: generateId(),
    incidentId: incidentId || null,
    type,
    title,
    content,
    recipients: Array.isArray(recipients) ? recipients : [],
    receipts: [],
    priority,
    status: 'sent',
    sentBy: operator || 'system',
    sentAt: getNow(),
    createdAt: getNow(),
    updatedAt: getNow()
  };

  notifications.push(notification);

  if (incidentId) {
    addTimelineEntry(
      incidentId,
      'notification_sent',
      `发送通知: ${title}`,
      operator || 'system',
      { notificationId: notification.id, type, recipientCount: recipients.length }
    );
  }

  res.status(201).json({
    code: 201,
    message: '通知发送成功',
    data: notification
  });
});

router.get('/', (req, res) => {
  const {
    incidentId,
    type,
    status,
    priority,
    unreadOnly,
    page = 1,
    pageSize = 20,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;

  let filtered = [...notifications];

  if (incidentId) {
    filtered = filtered.filter(n => n.incidentId === incidentId);
  }
  if (type) {
    filtered = filtered.filter(n => n.type === type);
  }
  if (status) {
    filtered = filtered.filter(n => n.status === status);
  }
  if (priority) {
    filtered = filtered.filter(n => n.priority === priority);
  }

  filtered.sort((a, b) => {
    const aVal = a[sortBy];
    const bVal = b[sortBy];
    if (sortOrder === 'asc') {
      return new Date(aVal) - new Date(bVal);
    }
    return new Date(bVal) - new Date(aVal);
  });

  const total = filtered.length;
  const pageNum = parseInt(page);
  const size = parseInt(pageSize);
  const start = (pageNum - 1) * size;
  const paginated = filtered.slice(start, start + size);

  res.json({
    code: 200,
    message: '查询成功',
    data: {
      list: paginated,
      total,
      page: pageNum,
      pageSize: size,
      totalPages: Math.ceil(total / size)
    }
  });
});

router.get('/:id', (req, res) => {
  const notification = findNotificationById(req.params.id);
  if (!notification) {
    return res.status(404).json({ code: 404, message: '通知不存在' });
  }
  res.json({ code: 200, message: '查询成功', data: notification });
});

router.post('/:id/receipt', (req, res) => {
  const notification = findNotificationById(req.params.id);
  if (!notification) {
    return res.status(404).json({ code: 404, message: '通知不存在' });
  }

  const { recipient, confirmed = true, remark = '', receiptTime } = req.body;
  if (!recipient || !recipient.name) {
    return res.status(400).json({ code: 400, message: '接收人信息不完整' });
  }

  const receipt = {
    id: generateId(),
    recipient: {
      name: recipient.name,
      role: recipient.role || '',
      organization: recipient.organization || ''
    },
    confirmed,
    remark,
    receiptTime: receiptTime || getNow()
  };

  notification.receipts.push(receipt);
  notification.updatedAt = getNow();

  if (notification.incidentId) {
    addTimelineEntry(
      notification.incidentId,
      'notification_receipt',
      `${recipient.name} 已回执通知: ${notification.title}`,
      recipient.name,
      { notificationId: notification.id, confirmed, remark }
    );
  }

  res.status(201).json({
    code: 201,
    message: '通知回执成功',
    data: receipt
  });
});

router.get('/:id/receipts', (req, res) => {
  const notification = findNotificationById(req.params.id);
  if (!notification) {
    return res.status(404).json({ code: 404, message: '通知不存在' });
  }

  res.json({
    code: 200,
    message: '查询成功',
    data: { receipts: notification.receipts || [] }
  });
});

router.post('/level-upgrade', (req, res) => {
  const {
    incidentId,
    oldLevel,
    newLevel,
    reason = '',
    recipients = [],
    operator
  } = req.body;

  if (!incidentId) {
    return res.status(400).json({ code: 400, message: '事件ID不能为空' });
  }

  const incident = findIncidentById(incidentId);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }

  const notification = {
    id: generateId(),
    incidentId,
    type: NOTIFICATION_TYPES.LEVEL_UPGRADE,
    title: `事件等级升级提醒: ${incident.title}`,
    content: `事件 "${incident.title}" 等级已从 ${oldLevel} 升级为 ${newLevel}。原因: ${reason || '事件态势恶化'}`,
    levelDetails: { oldLevel, newLevel, reason },
    recipients: Array.isArray(recipients) ? recipients : [],
    receipts: [],
    priority: 'high',
    status: 'sent',
    sentBy: operator || 'system',
    sentAt: getNow(),
    createdAt: getNow(),
    updatedAt: getNow()
  };

  notifications.push(notification);

  addTimelineEntry(
    incidentId,
    'level_upgrade_notification',
    `发送等级升级提醒通知`,
    operator || 'system',
    { notificationId: notification.id, oldLevel, newLevel }
  );

  res.status(201).json({
    code: 201,
    message: '升级提醒推送成功',
    data: notification
  });
});

router.post('/site-receipt', (req, res) => {
  const {
    incidentId,
    reporter,
    content,
    type = 'status_update',
    attachments = [],
    location
  } = req.body;

  if (!incidentId) {
    return res.status(400).json({ code: 400, message: '事件ID不能为空' });
  }

  const incident = findIncidentById(incidentId);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }
  if (!reporter || !reporter.name) {
    return res.status(400).json({ code: 400, message: '报告人信息不完整' });
  }
  if (!content || content.trim().length === 0) {
    return res.status(400).json({ code: 400, message: '回执内容不能为空' });
  }

  const receipt = {
    id: generateId(),
    incidentId,
    type,
    content,
    reporter: {
      name: reporter.name,
      role: reporter.role || '',
      phone: reporter.phone || '',
      organization: reporter.organization || ''
    },
    attachments: Array.isArray(attachments) ? attachments : [],
    location: location || incident.location,
    reportTime: getNow()
  };

  if (!incident.siteReceipts) {
    incident.siteReceipts = [];
  }
  incident.siteReceipts.push(receipt);
  incident.updatedAt = getNow();

  addTimelineEntry(
    incidentId,
    'site_receipt',
    `${reporter.name} 提交现场回执: ${content.substring(0, 30)}...`,
    reporter.name,
    { receiptId: receipt.id, type }
  );

  res.status(201).json({
    code: 201,
    message: '现场回执接收成功',
    data: receipt
  });
});

router.get('/:id/site-receipts', (req, res) => {
  const incident = findIncidentById(req.params.id);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '事件不存在' });
  }

  res.json({
    code: 200,
    message: '查询成功',
    data: { siteReceipts: incident.siteReceipts || [] }
  });
});

module.exports = router;
