function parsePagination(pageParam, pageSizeParam) {
  const DEFAULT_PAGE = 1;
  const DEFAULT_PAGE_SIZE = 20;
  const MAX_PAGE_SIZE = 200;

  const errors = [];

  let page;
  if (pageParam === undefined || pageParam === null || pageParam === '') {
    page = DEFAULT_PAGE;
  } else {
    const pageNum = Number(pageParam);
    if (isNaN(pageNum) || !Number.isInteger(pageNum)) {
      errors.push('page 参数必须是整数');
      page = DEFAULT_PAGE;
    } else if (pageNum <= 0) {
      errors.push('page 参数必须大于 0');
      page = DEFAULT_PAGE;
    } else {
      page = pageNum;
    }
  }

  let pageSize;
  if (pageSizeParam === undefined || pageSizeParam === null || pageSizeParam === '') {
    pageSize = DEFAULT_PAGE_SIZE;
  } else {
    const sizeNum = Number(pageSizeParam);
    if (isNaN(sizeNum) || !Number.isInteger(sizeNum)) {
      errors.push('pageSize 参数必须是整数');
      pageSize = DEFAULT_PAGE_SIZE;
    } else if (sizeNum <= 0) {
      errors.push('pageSize 参数必须大于 0');
      pageSize = DEFAULT_PAGE_SIZE;
    } else if (sizeNum > MAX_PAGE_SIZE) {
      errors.push(`pageSize 参数不能超过 ${MAX_PAGE_SIZE}`);
      pageSize = MAX_PAGE_SIZE;
    } else {
      pageSize = sizeNum;
    }
  }

  return { page, pageSize, errors };
}

function paginateArray(array, page, pageSize) {
  const total = array.length;
  const start = (page - 1) * pageSize;
  const list = array.slice(start, start + pageSize);
  const totalPages = Math.ceil(total / pageSize);

  return {
    list,
    total,
    page,
    pageSize,
    totalPages: totalPages < 0 ? 0 : totalPages
  };
}

function isValidNumber(val) {
  return typeof val === 'number' && !isNaN(val) && isFinite(val);
}

function validateLocation(location) {
  const errors = [];
  if (!location || typeof location !== 'object') {
    errors.push('location 不能为空');
    return { valid: false, errors };
  }
  if (!('lat' in location)) {
    errors.push('location.lat 字段缺失');
  } else if (!isValidNumber(location.lat)) {
    errors.push('location.lat 必须是有效的数字');
  } else if (location.lat < -90 || location.lat > 90) {
    errors.push('location.lat 必须在 -90 到 90 之间');
  }
  if (!('lng' in location)) {
    errors.push('location.lng 字段缺失');
  } else if (!isValidNumber(location.lng)) {
    errors.push('location.lng 必须是有效的数字');
  } else if (location.lng < -180 || location.lng > 180) {
    errors.push('location.lng 必须在 -180 到 180 之间');
  }
  return { valid: errors.length === 0, errors };
}

module.exports = {
  parsePagination,
  paginateArray,
  isValidNumber,
  validateLocation
};
