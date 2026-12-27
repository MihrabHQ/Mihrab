/*
 * Copyright (c) 2016-present Invertase Limited
 */
export function isNull(value: any): value is null {
  return value === null;
}

export function isObject(value: any): value is object {
  return value ? typeof value === 'object' && !Array.isArray(value) && !isNull(value) : false;
}

export function isFunction(value: any): value is Function {
  return value ? typeof value === 'function' : false;
}

export function isString(value: any): value is string {
  return typeof value === 'string';
}

export function isNumber(value: any): value is number {
  return typeof value === 'number';
}

export function isBoolean(value: any): value is boolean {
  return typeof value === 'boolean';
}

export function isArray(value: any): value is Array<any> {
  return Array.isArray(value);
}

export function isArrayOfStrings(value: any): value is Array<string> {
  if (!isArray(value)) return false;
  for (let i = 0; i < value.length; i++) {
    if (!isString(value[i])) return false;
  }
  return true;
}

export function isUndefined(value: any): value is undefined {
  return value === undefined;
}

export function isValidEnum(value: any, enumType: Record<string, any>): boolean {
  if (!Object.values(enumType).includes(value)) {
    return false;
  }

  return true;
}
