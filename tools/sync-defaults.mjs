#!/usr/bin/env node
/**
 * 把浏览器里保存的调参同步回仓库默认值。
 *
 * 用法：
 *   1. 在本地开发页面（localhost / 127.0.0.1）点 “Export All Presets”，
 *      全部预设 JSON 会复制到剪贴板。
 *   2. 运行 `node tools/sync-defaults.mjs`（优先读取下载目录，指定文件请用 --file）。
 *      也可以 `--file presets.json` 或 `--stdin`。
 *   3. 脚本会更新 config.js 的 DEFAULT_CONFIG / FACTORY_PRESETS，
 *      以及 guidelines/defaults.md 的 2.1 默认 JSON 与 2.3 预设覆盖表。
 *
 * 其他参数：
 *   --root <dir>   指定仓库根目录（用于测试）
 *   --dry-run      只报告会改什么，不写文件
 *   --check        不写文件；如果有差异则以退出码 1 结束（适合推送前检查）
 *   --help         显示帮助
 */
import fs from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(SCRIPT_DIR, '..');
const CURVE_T_MAX = 1000;
const CURVE_V_MIN = -3;
const CURVE_V_MAX = 3;

const ENUMS = {
  adsMode: ['hold', 'toggle'],
  fireMode: ['auto', 'semi'],
  slowStartMode: ['fastEnd', 'fastTimer', 'fastRatio'],
  recenterSlowStartMode: ['fastEnd', 'fastTimer', 'fastRatio'],
  vmPosTailMode: ['fastEnd', 'fastTimer', 'fastRatio'],
  vmRotTailMode: ['fastEnd', 'fastTimer', 'fastRatio'],
  holoCrossMode: ['center', 'outward', 'inward'],
  envelopeApproachFuncPos: ['倒数逼近', '指数逼近'],
  envelopeApproachFuncRot: ['倒数逼近', '指数逼近'],
  soundPack: ['sonniss_hk416', 'snake_556']
};

function parseArgs(argv) {
  const opts = {
    root: DEFAULT_ROOT,
    file: null,
    stdin: false,
    downloads: path.join(os.homedir(), 'Downloads'),
    clipboard: false,
    dryRun: false,
    check: false,
    help: false
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--root') { opts.root = path.resolve(argv[++i]); }
    else if (arg === '--file') { opts.file = path.resolve(argv[++i]); }
    else if (arg === '--stdin') { opts.stdin = true; }
    else if (arg === '--downloads') { opts.downloads = path.resolve(argv[++i]); }
    else if (arg === '--clipboard') { opts.clipboard = true; }
    else if (arg === '--dry-run') { opts.dryRun = true; }
    else if (arg === '--check') { opts.check = true; }
    else if (arg === '--help' || arg === '-h') { opts.help = true; }
    else if (!arg.startsWith('-')) { opts.file = path.resolve(arg); }
    else { throw new Error(`未知参数：${arg}`); }
  }
  return opts;
}

function readClipboard() {
  if (process.platform === 'win32') {
    const ps = '[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Get-Clipboard -Raw';
    return execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], {
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024
    });
  }
  if (process.platform === 'darwin') {
    return execFileSync('pbpaste', [], { encoding: 'utf8' });
  }
  for (const [cmd, args] of [
    ['wl-paste', ['--no-newline']],
    ['xclip', ['-selection', 'clipboard', '-o']]
  ]) {
    try {
      return execFileSync(cmd, args, { encoding: 'utf8' });
    } catch {
      /* try next */
    }
  }
  throw new Error('无法读取剪贴板：请安装 wl-clipboard / xclip，或改用 --file');
}

function findNewestDownload(dir) {
  try {
    if (!fs.existsSync(dir)) return null;
    const files = fs.readdirSync(dir)
      .filter((name) => /^repechage-presets-.*\.json$/i.test(name))
      .map((name) => {
        const file = path.join(dir, name);
        return { file, mtime: fs.statSync(file).mtimeMs };
      })
      .sort((a, b) => b.mtime - a.mtime);
    return files.length ? files[0].file : null;
  } catch {
    return null;
  }
}

function readInput(opts) {
  if (opts.stdin) {
    return fs.readFileSync(0, 'utf8');
  }
  if (opts.file) {
    return fs.readFileSync(opts.file, 'utf8');
  }
  if (!opts.clipboard) {
    const downloaded = findNewestDownload(opts.downloads);
    if (downloaded) {
      console.log(`读取下载文件：${downloaded}`);
      return fs.readFileSync(downloaded, 'utf8');
    }
  }
  return readClipboard();
}

function parseBundle(raw, baseLabel) {
  const text = String(raw).replace(/^\uFEFF/, '').trim();
  if (!text) throw new Error('输入为空：请先在页面点 “Download All Presets” 或 “Export All Presets”');
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error(`不是合法 JSON：${e.message}`);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('JSON 顶层必须是对象');
  }
  if (data.kind && data.kind !== 'repechage-presets') {
    throw new Error(`未知文件类型：${data.kind}`);
  }
  if (data.kind === 'repechage-presets' && data.version !== 1) {
    throw new Error(`不支持的预设版本：${data.version}`);
  }
  if (data.presets && typeof data.presets === 'object' && !Array.isArray(data.presets)) {
    return { presets: data.presets, active: data.active, single: false };
  }
  // 也接受单预设 JSON（Copy Config JSON 的结果）
  return { presets: { [baseLabel]: data }, active: baseLabel, single: true };
}

function findMatching(text, start, open, close) {
  let depth = 0;
  let state = 'normal';
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (state === 'line') {
      if (ch === '\n') state = 'normal';
      continue;
    }
    if (state === 'block') {
      if (ch === '*' && next === '/') { state = 'normal'; i++; }
      continue;
    }
    if (state === 'single' || state === 'double' || state === 'template') {
      if (ch === '\\') { i++; continue; }
      if ((state === 'single' && ch === "'") ||
          (state === 'double' && ch === '"') ||
          (state === 'template' && ch === '`')) {
        state = 'normal';
      }
      continue;
    }
    if (ch === '/' && next === '/') { state = 'line'; i++; continue; }
    if (ch === '/' && next === '*') { state = 'block'; i++; continue; }
    if (ch === "'") { state = 'single'; continue; }
    if (ch === '"') { state = 'double'; continue; }
    if (ch === '`') { state = 'template'; continue; }
    if (ch === open) { depth++; continue; }
    if (ch === close) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function extractComments(configText) {
  const comments = {};
  let section = null;
  for (const line of configText.split('\n')) {
    const sec = line.match(/^\s{2}([A-Za-z0-9_]+):\s*\{/);
    if (sec) { section = sec[1]; continue; }
    const kv = line.match(/^\s{4}([A-Za-z0-9_]+):.*?\/\/\s*(.+?)\s*$/);
    if (kv && section) comments[`${section}.${kv[1]}`] = kv[2];
  }
  return comments;
}

function formatScalar(value) {
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '0';
  if (typeof value === 'boolean') return String(value);
  return 'null';
}

function formatConfigBlock(config, comments) {
  const lines = ['const DEFAULT_CONFIG = {'];
  const sections = Object.keys(config);
  sections.forEach((section, si) => {
    lines.push(`  ${section}: {`);
    const keys = Object.keys(config[section]);
    keys.forEach((key, ki) => {
      const value = config[section][key];
      const comment = comments[`${section}.${key}`];
      const comma = ki === keys.length - 1 ? '' : ',';
      if (Array.isArray(value)) {
        lines.push(`    ${key}: [${comment ? ' // ' + comment : ''}`);
        for (let i = 0; i < value.length; i++) {
          const item = value[i];
          const itemComma = i === value.length - 1 ? '' : ',';
          lines.push(`      { t: ${formatScalar(item.t)}, v: ${formatScalar(item.v)} }${itemComma}`);
        }
        lines.push(`    ]${comma}`);
      } else if (isPlainObject(value)) {
        const objText = JSON.stringify(value, null, 2).split('\n').map((l, idx) => (idx === 0 ? l : '    ' + l)).join('\n');
        lines.push(`    ${key}: ${objText}${comma}`);
      } else {
        lines.push(`    ${key}: ${formatScalar(value)}${comma}${comment ? ' // ' + comment : ''}`);
      }
    });
    lines.push(`  }${si === sections.length - 1 ? '' : ','}`);
  });
  lines.push('};');
  return lines.join('\n');
}

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function cleanCurve(value) {
  if (!Array.isArray(value)) return null;
  const cleaned = value
    .filter((p) => p && Number.isFinite(p.t) && Number.isFinite(p.v))
    .map((p) => ({
      t: clamp(p.t, 0, CURVE_T_MAX),
      v: clamp(p.v, CURVE_V_MIN, CURVE_V_MAX)
    }))
    .sort((a, b) => a.t - b.t);
  return cleaned.length ? cleaned : null;
}

function mergePreset(target, source) {
  for (const key of Object.keys(target)) {
    const cur = target[key];
    const saved = source ? source[key] : undefined;
    if (saved === undefined) continue;
    if (key === 'dummyLoadouts' && isPlainObject(saved)) {
      for (const [lname, lval] of Object.entries(saved)) {
        if (isPlainObject(lval)) {
          cur[lname] = {
            maxHp: Number.isFinite(lval.maxHp) ? lval.maxHp : 100,
            maxStamina: Number.isFinite(lval.maxStamina) ? lval.maxStamina : 100,
            armorHead: Number.isFinite(lval.armorHead) ? lval.armorHead : 0,
            armorNeck: Number.isFinite(lval.armorNeck) ? lval.armorNeck : 0,
            armorUpperBody: Number.isFinite(lval.armorUpperBody) ? lval.armorUpperBody : 0,
            armorLowerBody: Number.isFinite(lval.armorLowerBody) ? lval.armorLowerBody : 0,
            armorUpperLimb: Number.isFinite(lval.armorUpperLimb) ? lval.armorUpperLimb : 0,
            armorLowerLimb: Number.isFinite(lval.armorLowerLimb) ? lval.armorLowerLimb : 0
          };
        }
      }
      continue;
    }
    if (isPlainObject(cur)) {
      if (isPlainObject(saved)) mergePreset(cur, saved);
      continue;
    }
    if (Array.isArray(cur)) {
      if (key === 'vertCurve' || key === 'horizCurve') {
        const cleaned = cleanCurve(saved);
        if (cleaned) target[key] = cleaned;
      } else if (Array.isArray(saved)) {
        target[key] = saved;
      }
      continue;
    }
    if (typeof saved !== typeof cur) continue;
    if (typeof cur === 'number') {
      if (Number.isFinite(saved)) target[key] = saved;
      continue;
    }
    if (typeof cur === 'string') {
      const allowed = ENUMS[key];
      if (allowed && !allowed.includes(saved)) continue;
      target[key] = saved;
      continue;
    }
    if (typeof cur === 'boolean') {
      target[key] = saved;
    }
  }
}

function sanitizePreset(source, template) {
  const differences = [];
  function compareShape(value, schema, prefix = '') {
    if (!isPlainObject(schema)) return;
    if (!isPlainObject(value)) {
      differences.push(`${prefix || '(root)'} 应为对象`);
      return;
    }
    for (const key of Object.keys(value)) {
      if (!Object.hasOwn(schema, key)) differences.push(`${prefix}${prefix ? '.' : ''}${key} 未在源码配置定义`);
    }
    for (const [key, expected] of Object.entries(schema)) {
      if (!Object.hasOwn(value, key)) differences.push(`${prefix}${prefix ? '.' : ''}${key} 缺失`);
      else if (isPlainObject(expected)) compareShape(value[key], expected, `${prefix}${prefix ? '.' : ''}${key}`);
    }
  }
  compareShape(source, template);
  if (differences.length) {
    const shown = differences.slice(0, 12).join('；');
    const rest = differences.length > 12 ? `；另有 ${differences.length - 12} 项` : '';
    throw new Error(`预设字段与源码配置结构不一致：${shown}${rest}。请检查新增调参项及浏览器导出。`);
  }
  const out = structuredClone(template);
  mergePreset(out, source);
  return out;
}

function deepDiff(base, next) {
  const out = {};
  for (const key of Object.keys(next)) {
    const b = base[key];
    const n = next[key];
    if (isPlainObject(b) && isPlainObject(n)) {
      const diff = deepDiff(b, n);
      if (Object.keys(diff).length) out[key] = diff;
    } else if (Array.isArray(n)) {
      if (JSON.stringify(b) !== JSON.stringify(n)) out[key] = n;
    } else if (b !== n) {
      out[key] = n;
    }
  }
  return out;
}

function indent(text, spaces) {
  const pad = ' '.repeat(spaces);
  return text.split('\n').map((line) => pad + line).join('\n');
}

function formatFactoryPresets(labels, baseLabel, base, presets) {
  const lines = [];
  lines.push('function buildFactoryPresets() {');
  lines.push('  const make = (overrides) => {');
  lines.push('    const preset = structuredClone(DEFAULT_CONFIG);');
  lines.push('    deepAssign(preset, overrides);');
  lines.push('    return preset;');
  lines.push('  };');
  lines.push('');
  lines.push('  return {');
  for (const label of labels) {
    if (label === baseLabel) continue;
    const diff = deepDiff(base, presets[label]);
    lines.push(`    // ${label}: overrides relative to ${baseLabel}`);
    lines.push(`    '${label}': make(`);
    lines.push(indent(JSON.stringify(diff, null, 2), 6));
    lines.push('    ),');
  }
  lines.push(`    // ${baseLabel} factory = DEFAULT_CONFIG`);
  lines.push(`    '${baseLabel}': structuredClone(DEFAULT_CONFIG)`);
  lines.push('  };');
  lines.push('}');
  return lines.join('\n');
}

function formatTableValue(value) {
  if (Array.isArray(value)) {
    return `[${value.map((p) => `{${formatScalar(p.t)},${formatScalar(p.v)}}`).join(',')}]`;
  }
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return formatScalar(value);
  if (typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

function buildPresetTable(diff, baseLabel) {
  const rows = [];
  const preferred = ['move', 'aim', 'recoil', 'viewmodel', 'audio'];
  const modules = [
    ...preferred.filter((m) => diff[m]),
    ...Object.keys(diff).filter((m) => !preferred.includes(m))
  ];
  for (const module of modules) {
    const data = diff[module];
    if (!isPlainObject(data) || !Object.keys(data).length) continue;
    const entries = Object.keys(data).map((key) => `\`${key} ${formatTableValue(data[key])}\``);
    rows.push(`| ${module} | ${entries.join('、')} |`);
  }
  if (!rows.length) rows.push(`| — | 继承 ${baseLabel} |`);
  return ['| 模块 | 覆盖值 |', '| :--- | :--- |', ...rows].join('\n');
}

function updateDesignDefaultJson(md, config) {
  const heading = md.indexOf('### 2.1 默认配置');
  if (heading < 0) throw new Error('defaults.md 中找不到 “### 2.1 默认配置”');
  const jsonStart = md.indexOf('```json', heading);
  if (jsonStart < 0) throw new Error('defaults.md 2.1 中找不到 json 代码块');
  const contentStart = md.indexOf('\n', jsonStart) + 1;
  const contentEnd = md.indexOf('```', contentStart);
  if (contentEnd < 0) throw new Error('defaults.md 2.1 json 代码块未闭合');
  const json = JSON.stringify(config, null, 2);
  return md.slice(0, contentStart) + json + '\n' + md.slice(contentEnd);
}

function updatePresetTables(md, diffs, baseLabel) {
  const heading = md.indexOf('### 2.3 手感预设');
  if (heading < 0) throw new Error('defaults.md 中找不到 “### 2.3 手感预设”');
  let sectionEnd = md.indexOf('\n---', heading);
  if (sectionEnd < 0) sectionEnd = md.length;
  let section = md.slice(heading, sectionEnd);

  for (const label of Object.keys(diffs)) {
    if (label === baseLabel) continue;
    const headingIdx = section.indexOf(`**${label}**`);
    if (headingIdx < 0) continue;
    const tableStart = section.indexOf('\n|', headingIdx);
    if (tableStart < 0) continue;
    const tableEnd = section.indexOf('\n\n', tableStart);
    if (tableEnd < 0) continue;
    const table = buildPresetTable(diffs[label], baseLabel);
    section = section.slice(0, tableStart + 1) + table + section.slice(tableEnd);
  }
  return md.slice(0, heading) + section + md.slice(sectionEnd);
}

function extractPresetLabels(source) {
  const match = source.match(/const PRESET_LABELS = \[([\s\S]*?)\];/);
  if (!match) throw new Error('config.js 中找不到 PRESET_LABELS');
  const labels = [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  if (!labels.length) throw new Error('PRESET_LABELS 为空');
  return labels;
}

function extractBaseLabel(source) {
  const base = source.match(/const BASE_PRESET = '([^']+)';/);
  if (base) return base[1];
  const fallback = source.match(/const DEFAULT_PRESET = '([^']+)';/);
  if (fallback) return fallback[1];
  throw new Error('config.js 中找不到 BASE_PRESET / DEFAULT_PRESET');
}

function evaluateCurrentPresets(defaultConfig, functionText, deepAssignText) {
  const make = new Function(
    'DEFAULT_CONFIG',
    'structuredClone',
    `${deepAssignText}\n${functionText}\nreturn buildFactoryPresets();`
  );
  return make(defaultConfig, structuredClone);
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('用法：node tools/sync-defaults.mjs [--file presets.json | --stdin] [--downloads <dir>] [--clipboard] [--dry-run] [--check] [--root <dir>]');
    console.log('默认读取 Downloads 中最新的 repechage-presets-*.json；找不到时读剪贴板。');
    console.log('--clipboard 可强制读剪贴板（页面 Export All Presets 的结果）。');
    return;
  }

  const configPath = path.join(opts.root, 'config.js');
  const designPath = path.join(opts.root, 'guidelines', 'defaults.md');
  let source = fs.readFileSync(configPath, 'utf8');
  let md = fs.readFileSync(designPath, 'utf8');
  const eolSource = source.includes('\r\n') ? '\r\n' : '\n';
  const eolMd = md.includes('\r\n') ? '\r\n' : '\n';
  source = source.replace(/\r\n/g, '\n');
  md = md.replace(/\r\n/g, '\n');

  const configStart = source.indexOf('const DEFAULT_CONFIG = {');
  if (configStart < 0) throw new Error('config.js 中找不到 DEFAULT_CONFIG');
  const configBraceStart = source.indexOf('{', configStart);
  const configBraceEnd = findMatching(source, configBraceStart, '{', '}');
  if (configBraceEnd < 0) throw new Error('DEFAULT_CONFIG 对象未闭合');
  const configText = source.slice(configBraceStart, configBraceEnd + 1);
  const defaultConfig = new Function('return (' + configText + ')')();
  const comments = extractComments(configText);

  const factoryStart = source.indexOf('function buildFactoryPresets() {');
  if (factoryStart < 0) throw new Error('config.js 中找不到 buildFactoryPresets');
  const factoryBraceStart = source.indexOf('{', factoryStart);
  const factoryBraceEnd = findMatching(source, factoryBraceStart, '{', '}');
  if (factoryBraceEnd < 0) throw new Error('buildFactoryPresets 未闭合');
  const factoryText = source.slice(factoryStart, factoryBraceEnd + 1);

  const deepAssignStart = source.indexOf('function deepAssign(');
  if (deepAssignStart < 0) throw new Error('config.js 中找不到 deepAssign');
  const deepAssignBraceStart = source.indexOf('{', deepAssignStart);
  const deepAssignBraceEnd = findMatching(source, deepAssignBraceStart, '{', '}');
  if (deepAssignBraceEnd < 0) throw new Error('deepAssign 未闭合');
  const deepAssignText = source.slice(deepAssignStart, deepAssignBraceEnd + 1);

  const labels = extractPresetLabels(source);
  const baseLabel = extractBaseLabel(source);
  if (!labels.includes(baseLabel)) throw new Error(`BASE_PRESET “${baseLabel}” 不在 PRESET_LABELS 中`);
  const currentPresets = evaluateCurrentPresets(defaultConfig, factoryText, deepAssignText);
  const bundle = parseBundle(readInput(opts), baseLabel);
  if (!bundle.single && !isDeepStrictEqual(Object.keys(bundle.presets).sort(), [...labels].sort())) {
    throw new Error('全部预设的名称或数量与 PRESET_LABELS 不一致，请重新下载完整预设。');
  }
  if (opts.file) console.log('读取文件：' + opts.file);
  if (bundle.single) {
    console.log(`检测到单个预设 JSON：将写入 DEFAULT_CONFIG（${baseLabel}），其余预设保持不变。`);
    console.log('要同步全部预设，请在页面点 “Download All Presets” 或 “Export All Presets”。');
  }

  const synced = {};
  for (const label of labels) {
    const template = currentPresets[label] || defaultConfig;
    const source = bundle.presets[label];
    if (Object.hasOwn(bundle.presets, label) && (!source || typeof source !== 'object' || Array.isArray(source))) {
      throw new Error(`预设 “${label}” 必须是配置对象`);
    }
    synced[label] = source ? sanitizePreset(source, template) : structuredClone(template);
  }
  const newDefault = synced[baseLabel];
  if (!newDefault) throw new Error(`输入中缺少 ${baseLabel} 预设`);

  const diffs = {};
  for (const label of labels) {
    diffs[label] = label === baseLabel ? {} : deepDiff(newDefault, synced[label]);
  }

  const newConfigBlock = formatConfigBlock(newDefault, comments);
  const newFactoryText = formatFactoryPresets(labels, baseLabel, newDefault, synced);
  // 比较原始输入与最终生成的预设，防止校验或生成过程静默丢弃字段值。
  const rebuilt = evaluateCurrentPresets(newDefault, newFactoryText, deepAssignText);
  for (const [label, source] of Object.entries(bundle.presets)) {
    if (!isDeepStrictEqual(source, rebuilt[label])) {
      throw new Error(label + ' 与生成结果不同，请检查类型、枚举、曲线及嵌套参数。');
    }
    if (opts.check && !isDeepStrictEqual(source, currentPresets[label])) {
      throw new Error(label + ' 与源码实际预设不一致。');
    }
  }
  console.log('已逐项核对 ' + Object.keys(bundle.presets).length + ' 套预设。');

  // 吃掉 DEFAULT_CONFIG 结尾原有的一个或多个分号，避免重复同步时累积 “;;”。
  let afterConfig = configBraceEnd + 1;
  while (source[afterConfig] === ';') afterConfig++;

  let sourceWithFactory = source.slice(0, configStart) + newConfigBlock + source.slice(afterConfig);
  const factoryStart2 = sourceWithFactory.indexOf('function buildFactoryPresets() {');
  if (factoryStart2 < 0) throw new Error('替换 DEFAULT_CONFIG 后找不到 buildFactoryPresets');
  sourceWithFactory =
    sourceWithFactory.slice(0, factoryStart2) +
    newFactoryText +
    sourceWithFactory.slice(factoryStart2 + factoryText.length);

  let newMd = updateDesignDefaultJson(md, newDefault);
  newMd = updatePresetTables(newMd, diffs, baseLabel);

  const changedSource = sourceWithFactory !== source;
  const changedMd = newMd !== md;

  if (opts.check) {
    if (changedSource || changedMd) {
      console.error('默认值未同步：config.js / defaults.md 与浏览器导出数据不一致。');
      console.error('请运行 `node tools/sync-defaults.mjs` 写入后再推送。');
      process.exit(1);
    }
    console.log('默认值已同步。');
    return;
  }

  if (opts.dryRun) {
    console.log(changedSource ? 'config.js 会更新。' : 'config.js 无变化。');
    console.log(changedMd ? 'defaults.md 会更新。' : 'defaults.md 无变化。');
    return;
  }

  if (changedSource) fs.writeFileSync(configPath, sourceWithFactory.replace(/\n/g, eolSource));
  if (changedMd) fs.writeFileSync(designPath, newMd.replace(/\n/g, eolMd));

  console.log('同步完成：');
  console.log(`- DEFAULT_CONFIG ← ${bundle.presets[baseLabel] ? `浏览器 ${baseLabel}` : '当前值'}`);
  console.log(`- FACTORY_PRESETS：${labels.length} 个预设（其余相对 ${baseLabel} 存差异）`);
  console.log(`- defaults.md 2.1 / 2.3：${changedMd ? '已更新' : '无变化'}`);
  console.log(`- config.js：${changedSource ? '已更新' : '无变化'}`);
  console.log('请用 `git diff` 检查后再推送。');
}

try {
  main();
} catch (err) {
  console.error(`同步失败：${err.message}`);
  process.exit(1);
}
