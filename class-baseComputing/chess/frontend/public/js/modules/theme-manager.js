/**
 * 主题管理模块
 * 负责亮色/暗色主题切换
 */

// 主题常量
const THEMES = {
  LIGHT: 'light',
  DARK: 'dark'
};

// 本地存储键名
const THEME_STORAGE_KEY = 'gomoku_theme';

// DOM 元素
let themeToggleBtn = null;
let themeIcon = null;
let themeText = null;

/**
 * 初始化主题管理器
 */
function initThemeManager() {
  // 获取DOM元素
  themeToggleBtn = document.getElementById('themeToggle');
  if (!themeToggleBtn) {
    console.warn('主题切换按钮未找到');
    return;
  }

  themeIcon = themeToggleBtn.querySelector('.icon');
  themeText = themeToggleBtn.querySelector('.text');

  // 加载保存的主题
  const savedTheme = loadTheme();
  setTheme(savedTheme);

  // 添加事件监听
  themeToggleBtn.addEventListener('click', toggleTheme);
  themeToggleBtn.addEventListener('keydown', handleKeyPress);

  console.log('主题管理器初始化完成，当前主题:', savedTheme);
}

/**
 * 加载保存的主题
 * @returns {string} 主题名称
 */
function loadTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved && (saved === THEMES.LIGHT || saved === THEMES.DARK)) {
      return saved;
    }
  } catch (err) {
    console.warn('无法读取本地存储的主题设置:', err);
  }

  // 默认使用系统偏好
  return prefersDarkScheme() ? THEMES.DARK : THEMES.LIGHT;
}

/**
 * 保存主题到本地存储
 * @param {string} theme - 主题名称
 */
function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch (err) {
    console.warn('无法保存主题到本地存储:', err);
  }
}

/**
 * 检查系统是否偏好暗色主题
 * @returns {boolean}
 */
function prefersDarkScheme() {
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * 设置主题
 * @param {string} theme - 主题名称
 */
function setTheme(theme) {
  if (![THEMES.LIGHT, THEMES.DARK].includes(theme)) {
    console.error('无效的主题:', theme);
    return;
  }

  // 更新HTML属性
  document.documentElement.setAttribute('data-theme', theme);

  // 更新按钮文本和图标
  updateToggleButton(theme);

  // 保存设置
  saveTheme(theme);

  // 触发自定义事件
  const event = new CustomEvent('themechange', { detail: { theme } });
  document.dispatchEvent(event);

  console.log('主题已切换为:', theme);
}

/**
 * 更新切换按钮的状态
 * @param {string} theme - 当前主题
 */
function updateToggleButton(theme) {
  if (!themeToggleBtn || !themeIcon || !themeText) return;

  if (theme === THEMES.LIGHT) {
    themeIcon.textContent = '🌙';
    themeText.textContent = '暗色模式';
    themeToggleBtn.setAttribute('aria-label', '切换到暗色模式');
  } else {
    themeIcon.textContent = '☀️';
    themeText.textContent = '亮色模式';
    themeToggleBtn.setAttribute('aria-label', '切换到亮色模式');
  }
}

/**
 * 切换主题
 */
function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute('data-theme') || THEMES.LIGHT;
  const newTheme = currentTheme === THEMES.LIGHT ? THEMES.DARK : THEMES.LIGHT;
  setTheme(newTheme);
}

/**
 * 处理键盘事件（无障碍支持）
 * @param {KeyboardEvent} event
 */
function handleKeyPress(event) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    toggleTheme();
  }
}

/**
 * 获取当前主题
 * @returns {string} 当前主题名称
 */
function getCurrentTheme() {
  return document.documentElement.getAttribute('data-theme') || THEMES.LIGHT;
}

/**
 * 监听系统主题变化
 */
function watchSystemTheme() {
  if (!window.matchMedia) return;

  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

  const handleChange = (e) => {
    // 只有在用户没有明确选择主题时才跟随系统
    const savedTheme = loadTheme();
    const isUsingSavedTheme = savedTheme === THEMES.LIGHT || savedTheme === THEMES.DARK;

    if (!isUsingSavedTheme) {
      const newTheme = e.matches ? THEMES.DARK : THEMES.LIGHT;
      setTheme(newTheme);
    }
  };

  // 添加监听
  mediaQuery.addEventListener('change', handleChange);

  // 返回清理函数
  return () => mediaQuery.removeEventListener('change', handleChange);
}

// 自动初始化（当模块加载时）
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initThemeManager);
} else {
  initThemeManager();
}