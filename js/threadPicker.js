import { THREAD_LIBRARY } from './threadLibrary.js';
import { vizState, vizThreadInfo, updateProgressSegments, renderVisualizerFrame } from './visualizer.js';
import { trackEvent } from './analytics.js';

const COLOR_FAMILY_ORDER = ['white', 'yellow', 'orange', 'red', 'pink', 'purple', 'blue', 'green', 'brown', 'gray'];

let threadPickerState = {
  colorIndex: null,
  selectedColor: null,
  selectedThread: null,
  selectedBrand: THREAD_LIBRARY.defaultBrand,
  showAllBrands: false,
  sortBy: 'number',
  searchTerm: ''
};

// Get available colors for current brand filter
function getAvailableColors(brandFilter) {
  if (!brandFilter || brandFilter === '_all') {
    return THREAD_LIBRARY.allColors;
  }
  return THREAD_LIBRARY.brands[brandFilter]?.colors || [];
}

// Find thread by ID across all brands
function findThreadById(threadId) {
  return THREAD_LIBRARY.allColors.find(t => t.id === threadId);
}

function openThreadPicker(colorIndex, currentColor) {
  threadPickerState.colorIndex = colorIndex;
  threadPickerState.selectedColor = currentColor;
  threadPickerState.selectedThread = null;

  // Find if current color matches a thread
  const matchingThread = THREAD_LIBRARY.allColors.find(t => t.hex.toLowerCase() === currentColor.toLowerCase());
  if (matchingThread) {
    threadPickerState.selectedThread = matchingThread;
    threadPickerState.selectedBrand = matchingThread.brand;
  }

  // Update UI
  renderThreadSwatches();
  updateThreadPreview();

  // Set custom hex input
  document.getElementById('threadCustomHex').value = currentColor;
  document.getElementById('threadCustomColor').value = currentColor;

  // Show modal
  document.getElementById('threadPickerOverlay').classList.add('active');
}

function closeThreadPicker() {
  document.getElementById('threadPickerOverlay').classList.remove('active');
}

function renderThreadSwatches() {
  const container = document.getElementById('threadPickerSwatches');
  const searchTerm = document.getElementById('threadPickerSearch').value.toLowerCase();

  // Get colors based on brand filter
  let colors = getAvailableColors(threadPickerState.showAllBrands ? '_all' : threadPickerState.selectedBrand);

  // Filter by search
  if (searchTerm) {
    colors = colors.filter(c =>
      c.name.toLowerCase().includes(searchTerm) ||
      c.number.includes(searchTerm) ||
      c.brand.toLowerCase().includes(searchTerm)
    );
  }

  // Sort
  if (threadPickerState.sortBy === 'family') {
    colors.sort((a, b) => {
      const aIdx = COLOR_FAMILY_ORDER.indexOf(a.family);
      const bIdx = COLOR_FAMILY_ORDER.indexOf(b.family);
      if (aIdx !== bIdx) return aIdx - bIdx;
      if (a.brand !== b.brand) return a.brand.localeCompare(b.brand);
      return a.number.localeCompare(b.number, undefined, { numeric: true });
    });

    // Group by family with headers
    let html = '';
    let currentFamily = null;

    colors.forEach(color => {
      if (color.family !== currentFamily) {
        currentFamily = color.family;
        const familyName = currentFamily.charAt(0).toUpperCase() + currentFamily.slice(1) + 's';
        html += `<div class="thread-family-header">${familyName}</div>`;
      }
      html += renderSwatchHTML(color);
    });

    container.innerHTML = html;
  } else {
    // Sort by brand then number
    colors.sort((a, b) => {
      if (a.brand !== b.brand) return a.brand.localeCompare(b.brand);
      return a.number.localeCompare(b.number, undefined, { numeric: true });
    });

    // Group by brand if showing all brands
    if (threadPickerState.showAllBrands) {
      let html = '';
      let currentBrand = null;

      colors.forEach(color => {
        if (color.brand !== currentBrand) {
          currentBrand = color.brand;
          const brandName = THREAD_LIBRARY.brands[currentBrand].name;
          html += `<div class="thread-family-header">${brandName}</div>`;
        }
        html += renderSwatchHTML(color);
      });

      container.innerHTML = html;
    } else {
      container.innerHTML = colors.map(c => renderSwatchHTML(c)).join('');
    }
  }

  // Add click handlers
  container.querySelectorAll('.thread-swatch').forEach(swatch => {
    swatch.addEventListener('click', () => {
      const threadId = swatch.dataset.threadId;
      const thread = findThreadById(threadId);
      if (thread) {
        selectThread(thread);
      }
    });
  });
}

function renderSwatchHTML(color) {
  const isSelected = threadPickerState.selectedThread?.id === color.id;
  const brandAbbrev = color.brand.substring(0, 3).toUpperCase();

  return `
    <div class="thread-swatch ${isSelected ? 'selected' : ''}" data-thread-id="${color.id}" data-brand="${color.brand}">
      <div class="thread-swatch-color" style="background: ${color.hex}"></div>
      <div class="thread-swatch-brand">${brandAbbrev}</div>
      <div class="thread-swatch-id">#${color.number}</div>
      <div class="thread-swatch-name">${color.name}</div>
    </div>
  `;
}

function selectThread(thread) {
  threadPickerState.selectedThread = thread;
  threadPickerState.selectedColor = thread.hex;

  // Update custom inputs
  document.getElementById('threadCustomHex').value = thread.hex;
  document.getElementById('threadCustomColor').value = thread.hex;

  // Update preview
  updateThreadPreview();

  // Update swatch selection
  document.querySelectorAll('.thread-swatch').forEach(s => {
    s.classList.toggle('selected', s.dataset.threadId === thread.id);
  });
}

function updateThreadPreview() {
  const swatch = document.getElementById('threadPreviewSwatch');
  const name = document.getElementById('threadPreviewName');
  const details = document.getElementById('threadPreviewDetails');

  swatch.style.background = threadPickerState.selectedColor;

  if (threadPickerState.selectedThread) {
    name.textContent = `${THREAD_LIBRARY.brands[threadPickerState.selectedThread.brand].name} #${threadPickerState.selectedThread.number} ${threadPickerState.selectedThread.name}`;
    details.textContent = `${THREAD_LIBRARY.brands[threadPickerState.selectedThread.brand].name} \u2022 ${threadPickerState.selectedThread.family}`;
  } else {
    name.textContent = 'Custom Color';
    details.textContent = threadPickerState.selectedColor;
  }
}

function applyThreadSelection() {
  if (threadPickerState.colorIndex !== null && threadPickerState.selectedColor) {
    trackEvent('Thread Color Applied', { source: threadPickerState.selectedThread ? 'library' : 'custom' });
    vizState.colors[threadPickerState.colorIndex] = threadPickerState.selectedColor;
    vizThreadInfo[threadPickerState.colorIndex] = threadPickerState.selectedThread;

    // Update the swatch display
    const swatch = document.querySelector(`.viz-color-swatch[data-color-index="${threadPickerState.colorIndex}"]`);
    if (swatch) {
      swatch.style.background = threadPickerState.selectedColor;
    }

    // Update the thread info text
    const colorItem = swatch?.closest('.viz-color-item');
    const threadInfoEl = colorItem?.querySelector('.viz-color-thread');
    if (threadInfoEl) {
      if (threadPickerState.selectedThread) {
        threadInfoEl.textContent = `#${threadPickerState.selectedThread.number} ${threadPickerState.selectedThread.name}`;
      } else {
        threadInfoEl.textContent = threadPickerState.selectedColor.toUpperCase();
      }
    }

    // Update progress bar segments with new colors
    updateProgressSegments();

    // Re-render if not playing
    if (!vizState.isPlaying) {
      renderVisualizerFrame();
    }
  }

  closeThreadPicker();
}

// Setup thread picker event listeners
function setupThreadPickerEvents() {
  // Close button
  document.getElementById('threadPickerClose')?.addEventListener('click', closeThreadPicker);
  document.getElementById('threadPickerCancel')?.addEventListener('click', closeThreadPicker);

  // Apply button
  document.getElementById('threadPickerApply')?.addEventListener('click', applyThreadSelection);

  // Click outside to close
  document.getElementById('threadPickerOverlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'threadPickerOverlay') {
      closeThreadPicker();
    }
  });

  // Sort buttons
  document.querySelectorAll('.thread-picker-sort button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.thread-picker-sort button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      threadPickerState.sortBy = btn.dataset.sort;
      renderThreadSwatches();
    });
  });

  // Search
  document.getElementById('threadPickerSearch')?.addEventListener('input', () => {
    renderThreadSwatches();
  });

  // Brand filter
  document.getElementById('threadBrandFilter')?.addEventListener('change', (e) => {
    threadPickerState.showAllBrands = e.target.value === '_all';
    threadPickerState.selectedBrand = e.target.value === '_all' ? THREAD_LIBRARY.defaultBrand : e.target.value;
    renderThreadSwatches();
  });

  // Custom hex input
  document.getElementById('threadCustomHex')?.addEventListener('input', (e) => {
    let hex = e.target.value;
    if (!hex.startsWith('#')) hex = '#' + hex;
    if (/^#[0-9A-Fa-f]{6}$/.test(hex)) {
      threadPickerState.selectedColor = hex;
      threadPickerState.selectedThread = null;
      document.getElementById('threadCustomColor').value = hex;
      updateThreadPreview();
      document.querySelectorAll('.thread-swatch').forEach(s => s.classList.remove('selected'));
    }
  });

  // Custom color picker
  document.getElementById('threadCustomColor')?.addEventListener('input', (e) => {
    threadPickerState.selectedColor = e.target.value;
    threadPickerState.selectedThread = null;
    document.getElementById('threadCustomHex').value = e.target.value;
    updateThreadPreview();
    document.querySelectorAll('.thread-swatch').forEach(s => s.classList.remove('selected'));
  });
}

export {
  openThreadPicker,
  closeThreadPicker,
  applyThreadSelection,
  setupThreadPickerEvents
};
