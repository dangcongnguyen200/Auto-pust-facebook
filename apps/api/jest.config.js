/** @type {import('jest').Config} */
module.exports = {
  rootDir: ".",
  testEnvironment: "node",
  testRegex: ".*\\.spec\\.ts$",
  transform: {
    "^.+\\.ts$": [
      "ts-jest",
      {
        tsconfig: {
          module: "commonjs",
          target: "ES2021",
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          esModuleInterop: true,
          allowSyntheticDefaultImports: true,
          strictNullChecks: true,
          skipLibCheck: true,
          isolatedModules: true,
        },
      },
    ],
  },
  // @nestjs/jwt + @nestjs/config v12 là package ESM-only ({"type":"module"}) nên Jest không require() được.
  // Thay bằng shim CJS — chỉ trong unit test, runtime thật không đổi.
  moduleNameMapper: {
    "^@nestjs/jwt$": "<rootDir>/test/nestjs-jwt-cjs-shim.js",
    "^@nestjs/config$": "<rootDir>/test/nestjs-config-cjs-shim.js",
  },
  moduleFileExtensions: ["ts", "js", "json"],
  clearMocks: true,
};
