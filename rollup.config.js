import resolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import terser from '@rollup/plugin-terser';

export default [
  {
    input: 'src/world-map.js',
    output: {
      file: 'dist/world-map.js',
      format: 'umd',
      name: 'WorldMap',
      sourcemap: true,
      exports: 'named'
    },
    plugins: [resolve(), commonjs()]
  },
  {
    input: 'src/world-map.js',
    output: {
      file: 'dist/world-map.min.js',
      format: 'umd',
      name: 'WorldMap',
      exports: 'named'
    },
    plugins: [resolve(), commonjs(), terser()]
  },
  {
    input: 'src/world-map.js',
    output: {
      file: 'dist/world-map.mjs',
      format: 'es',
      sourcemap: true
    },
    plugins: [resolve(), commonjs()]
  }
];
