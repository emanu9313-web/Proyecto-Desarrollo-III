/**
 * PROPÓSITO: Configuración de Jest para las pruebas de pedidos (unitarias en la Fase 4, E2E en la Fase 5).
 * CAPA: herramienta de pruebas (no forma parte de la aplicación).
 * SE CONECTA CON: tsconfig.test.json (cómo se compila TypeScript en las pruebas) y los archivos *.spec.ts.
 * LIBRERÍAS:
 *  - jest: ejecuta las pruebas y mide la cobertura.
 *  - ts-jest: permite que Jest entienda TypeScript.
 */
module.exports = {
  preset: 'ts-jest/presets/default-esm',
  testEnvironment: 'node',
  extensionsToTreatAsEsm: ['.ts'],
  testRegex: '.*\\.(spec|e2e-spec)\\.ts$',
  moduleFileExtensions: ['ts', 'js', 'json'],
  transform: {
    '^.+\\.ts$': ['ts-jest', { useESM: true, tsconfig: '<rootDir>/tsconfig.test.json' }],
  },
  // La guía exige al menos 80 % de cobertura en dominio y aplicación.
  collectCoverageFrom: ['src/domain/**/*.ts', 'src/application/**/*.ts', '!src/**/*.spec.ts'],
  coverageThreshold: {
    global: { statements: 80, branches: 80, functions: 80, lines: 80 },
  },
};
