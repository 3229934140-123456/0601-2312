const express = require('express');
const router = express.Router();
const {
  TASK_STATUS,
  tasks,
  incidents,
  generateId,
  getNow,
  addTimelineEntry,
  saveData
} = require('../data/store');
const { parsePagination, paginateArray } = require('../utils/pagination');

function findTaskById(id) {
  return tasks.find(t => t.id === id);
}

function findIncidentById(id) {
  return incidents.find(i => i.id === id);
}

router.post('/', (req, res) => {
  const {
    incidentId,
    title,
    description = '',
    type = 'general',
    priority = 'medium',
    assignee,
    deadline,
    operator
  } = req.body;

  if (!incidentId) {
    return res.status(400).json({ code: 400, message: '事件ID不能为空' });
  }
  if (!title || title.trim().length === 0) {
    return res.status(400).json({ code: 400, message: '任务标题不能为空' });
  }

  const incident = findIncidentById(incidentId);
  if (!incident) {
    return res.status(404).json({ code: 404, message: '关联事件不存在' });
  }

  const task = {
    id: generateId(),
    incidentId,
    title,
    description,
    type,
    priority,
    status: assignee ? TASK_STATUS.ASSIGNED : TASK_STATUS.PENDING,
    assignee: assignee || null,
    deadline: deadline || null,
    startedAt: null,
    completedAt: null,
    createdBy: operator || 'system',
    createdAt: getNow(),
    updatedAt: getNow()
  };

  tasks.push(task);
  saveData();

  addTimelineEntry(
    incidentId,
    'task_created',
    `创建处置任务: ${title}`,
    operator || 'system',
    { taskId: task.id, priority, assignee }
  );

  res.status(201).json({
    code: 201,
    message: '处置任务创建成功',
    data: task
  });
});

router.get('/', (req, res) => {
  const {
    incidentId,
    status,
    priority,
    type,
    assignee,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;

  const { page, pageSize, errors: pageErrors } = parsePagination(req.query.page, req.query.pageSize);

  let filtered = [...tasks];

  if (incidentId) {
    filtered = filtered.filter(t => t.incidentId === incidentId);
  }
  if (status) {
    filtered = filtered.filter(t => t.status === status);
  }
  if (priority) {
    filtered = filtered.filter(t => t.priority === priority);
  }
  if (type) {
    filtered = filtered.filter(t => t.type === type);
  }
  if (assignee) {
    filtered = filtered.filter(t =>
      t.assignee && t.assignee.name && t.assignee.name.includes(assignee)
    );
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
  const task = findTaskById(req.params.id);
  if (!task) {
    return res.status(404).json({ code: 404, message: '任务不存在' });
  }
  res.json({ code: 200, message: '查询成功', data: task });
});

router.put('/:id/assign', (req, res) => {
  const task = findTaskById(req.params.id);
  if (!task) {
    return res.status(404).json({ code: 404, message: '任务不存在' });
  }

  const { assignee, operator } = req.body;
  if (!assignee || !assignee.name) {
    return res.status(400).json({ code: 400, message: '指派人员信息不完整' });
  }

  task.assignee = {
    name: assignee.name,
    role: assignee.role || '',
    phone: assignee.phone || '',
    organization: assignee.organization || ''
  };
  task.status = TASK_STATUS.ASSIGNED;
  task.updatedAt = getNow();
  saveData();

  addTimelineEntry(
    task.incidentId,
    'task_assigned',
    `任务 "${task.title}" 已分派给 ${assignee.name}`,
    operator || 'system',
    { taskId: task.id, assignee: task.assignee }
  );

  res.json({ code: 200, message: '任务分派成功', data: task });
});

router.put('/:id/status', (req, res) => {
  const task = findTaskById(req.params.id);
  if (!task) {
    return res.status(404).json({ code: 404, message: '任务不存在' });
  }

  const { status, remark, operator } = req.body;
  if (!status || !Object.values(TASK_STATUS).includes(status)) {
    return res.status(400).json({ code: 400, message: '任务状态无效' });
  }

  const oldStatus = task.status;
  task.status = status;
  task.updatedAt = getNow();

  if (status === TASK_STATUS.IN_PROGRESS && !task.startedAt) {
    task.startedAt = getNow();
  }
  if (status === TASK_STATUS.COMPLETED) {
    task.completedAt = getNow();
  }
  saveData();

  addTimelineEntry(
    task.incidentId,
    'task_status_changed',
    `任务 "${task.title}" 状态从 ${oldStatus} 变更为 ${status}`,
    operator || 'system',
    { taskId: task.id, oldStatus, newStatus: status, remark: remark || '' }
  );

  res.json({ code: 200, message: '任务状态更新成功', data: task });
});

router.put('/:id', (req, res) => {
  const task = findTaskById(req.params.id);
  if (!task) {
    return res.status(404).json({ code: 404, message: '任务不存在' });
  }

  const { title, description, priority, deadline, operator } = req.body;

  if (title !== undefined) task.title = title;
  if (description !== undefined) task.description = description;
  if (priority !== undefined) task.priority = priority;
  if (deadline !== undefined) task.deadline = deadline;
  task.updatedAt = getNow();
  saveData();

  addTimelineEntry(
    task.incidentId,
    'task_updated',
    `任务 "${task.title}" 已更新`,
    operator || 'system',
    { taskId: task.id }
  );

  res.json({ code: 200, message: '任务更新成功', data: task });
});

router.delete('/:id', (req, res) => {
  const taskIndex = tasks.findIndex(t => t.id === req.params.id);
  if (taskIndex === -1) {
    return res.status(404).json({ code: 404, message: '任务不存在' });
  }

  const task = tasks[taskIndex];
  tasks.splice(taskIndex, 1);
  saveData();

  addTimelineEntry(
    task.incidentId,
    'task_deleted',
    `任务 "${task.title}" 已删除`,
    'system',
    { taskId: task.id }
  );

  res.json({ code: 200, message: '任务删除成功' });
});

module.exports = router;
