/**
 * Shim CJS cho @nestjs/config v12 (package ESM-only).
 * Unit test chỉ cần ConfigService.get() đọc từ một object env.
 */
const { Injectable } = require('@nestjs/common');

class ConfigService {
  constructor(internalConfig = {}) {
    this.internalConfig = internalConfig || {};
  }

  get(key, defaultValue) {
    const value = this.internalConfig[key];
    return value === undefined ? defaultValue : value;
  }

  getOrThrow(key) {
    const value = this.get(key);
    if (value === undefined) throw new Error(`Config key "${key}" does not exist`);
    return value;
  }

  set(key, value) {
    this.internalConfig[key] = value;
  }
}

/** Stub tối thiểu để `ConfigModule.forRoot(...)` không nổ khi import module ở test. */
const ConfigModule = {
  forRoot: () => ({ module: class ConfigModuleStub {} }),
  forFeature: () => ({ module: class ConfigModuleStub {} }),
};

module.exports = { ConfigService, ConfigModule, Injectable };
