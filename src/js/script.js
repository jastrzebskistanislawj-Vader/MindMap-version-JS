// Moduły Electron i Node.js (ipcRenderer, webUtils, path, fs)
// są importowane w pliku ui-editors.js i przypisane do zmiennych globalnych.

// --- Globalne zmienne stanu ---
let currentProjectPath = null;
let hasUnsavedChanges = false; // Track if the current project has unsaved changes

// Function to mark that there are unsaved changes
function markUnsavedChanges() {
    hasUnsavedChanges = true;
}

// Function to mark that changes have been saved
function markChangesSaved() {
    hasUnsavedChanges = false;
}

// Function to show a save prompt dialog
async function showSavePrompt() {
    return new Promise((resolve) => {
        // Create modal overlay
        const modal = document.createElement('div');
        modal.className = 'modal-overlay';
        modal.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background-color: rgba(0, 0, 0, 0.5);
            display: flex;
            justify-content: center;
            align-items: center;
            z-index: 10000;
        `;
        
        // Create dialog box
        const dialog = document.createElement('div');
        dialog.className = 'save-prompt-dialog';
        dialog.style.cssText = `
            background: #2d2d2d;
            border-radius: 0;
            padding: 24px;
            min-width: 300px;
            max-width: 500px;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
            color: #ffffff;
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
        `;
        
        // Dialog content
        dialog.innerHTML = `
            <h3 style="margin-top: 0; margin-bottom: 16px; font-weight: 600;">Zapisać zmiany?</h3>
            <p style="margin-bottom: 24px; color: #cccccc;">Masz niezapisane zmiany w bieżącym projekcie. Czy chcesz je zapisać przed otwarciem innego projektu?</p>
            <div style="display: flex; justify-content: flex-end; gap: 12px;">
                <button id="cancel-btn" style="background: #444; color: white; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer;">Anuluj</button>
                <button id="no-save-btn" style="background: #666; color: white; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer;">Nie zapisuj</button>
                <button id="save-btn" style="background: #007acc; color: white; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer;">Zapisz</button>
            </div>
        `;
        
        // Add to DOM
        modal.appendChild(dialog);
        document.body.appendChild(modal);
        
        // Handle button clicks
        document.getElementById('save-btn').addEventListener('click', () => {
            modal.remove();
            resolve('save');
        });
        document.getElementById('no-save-btn').addEventListener('click', () => {
            modal.remove();
            resolve('no-save');
        });
        
        document.getElementById('cancel-btn').addEventListener('click', () => {
            modal.remove();
            resolve('cancel');
        });
        
        // Close on escape key
        const handleEscape = (e) => {
            if (e.key === 'Escape') {
                modal.remove();
                resolve('cancel');
                document.removeEventListener('keydown', handleEscape);
            }
        };
        document.addEventListener('keydown', handleEscape);
    });
}
window.nodes = [];
window.connections = [];
let nodeIdCounter = 0;
let connectionIdCounter = 0;
let activeNode = null;
let selectedNodes = new Set();
let isSelecting = false;
let selectionBox = null;
let selectionStartPos = { x: 0, y: 0 };
let isDragging = false;
let offset = { x: 0, y: 0 };
let isDrawingConnection = false;
let connectionStartNode = null;
let tempLine = null;
let activeCustomElement = null;

// Global image cache system
let imageCache = {
    currentProject: [],
    otherProjects: [],
    isLoaded: false,
    lastUpdated: null
};

// Image preloading functions
async function preloadImageList() {
    try {
        console.log('Preloading image list...');
        const separatedImages = await ipcRenderer.invoke('get-separated-image-files');
        imageCache.currentProject = separatedImages.currentProject || [];
        imageCache.otherProjects = separatedImages.otherProjects || [];
        imageCache.isLoaded = true;
        imageCache.lastUpdated = Date.now();
        console.log('Image list preloaded:', {
            currentProject: imageCache.currentProject.length,
            otherProjects: imageCache.otherProjects.length
        });
    } catch (error) {
        console.error('Error preloading image list:', error);
        imageCache.isLoaded = false;
    }
}

// Make preloadImageList available globally
window.preloadImageList = preloadImageList;

// Function to get cached images (used by image search)
function getCachedImages() {
    return {
        currentProject: imageCache.currentProject,
        otherProjects: imageCache.otherProjects,
        isLoaded: imageCache.isLoaded
    };
}

// Make getCachedImages available globally
window.getCachedImages = getCachedImages;
let customElementOffset = { x: 0, y: 0 };
let activeResizeHandle = null;
let customElementResizeStart = {};
let isResizing = false;
let resizeStart = { x: 0, y: 0, width: 0, height: 0 };
let isMasterCopyModeActive = false;
let clonedNode = null;
let copySourceNodeEl = null;
let isStyleCopyMode = false;
let copiedStyle = null;
let isSizeCopyMode = false;
let copiedSize = null;
let isLayoutCopyMode = false;
let copiedLayout = null;
let isContentCopyMode = false;
let copiedContent = null;
let isGridActive = false;
let gridX = 50;
let gridY = 50;
let isSnapActive = false;
let snapPoint = 'topLeft';
let topNodeZ = 10;
let scale = 1;
let panX = 0;
let panY = 0;
let isPanning = false;
let panStart = { x: 0, y: 0 };

// --- Globalne stałe ---
const SVG_OFFSET = 20000;
const SVG_SIZE = 40000;

// --- Globalne referencje do elementów DOM ---
let canvas, addNodeBtn, viewport, copyStyleBtn, toggleCopyModeBtn, copyOptionsContainer, 
    copySizeBtn, copyLayoutBtn, copyContentBtn, gridToggleBtn, gridInputsContainer, 
    snapToggleBtn, snapOptionsContainer, gridXInput, gridYInput, svg, alignVerticalBtn, 
    alignHorizontalBtn, contextualToolbarSeparator,
    explorerBtn, searchBtn, extensionsBtn, settingsBtn, sidebarContent, imageSearchBtn,
    scrollLeftArrow, scrollRightArrow;

// --- Główne funkcje narzędziowe ---

window.applyStylesToElement = function(element, nodeData) {
    const styles = nodeData.styles;
    element.style.backgroundColor = styles.backgroundColor;
    element.style.borderColor = styles.borderColor;
    element.style.color = styles.color;
    element.style.borderWidth = `${styles.borderWidth}px`;
    
    // Handle border style
    element.style.borderStyle = styles.borderStyle || 'solid';
    
    // Handle shape and border radius
    if (styles.shape === 'ellipse') {
        element.style.borderRadius = '50%';
    } else {
        // Apply custom border radius
        let borderRadius = styles.borderRadius || 0;
        element.style.borderRadius = `${borderRadius}px`;
    }
    
    if (styles.width) element.style.width = `${styles.width}px`;
    if (styles.height) element.style.height = `${styles.height}px`;

    if (styles.backgroundImage && styles.backgroundType === 'image') {
        const imageUrl = `project-asset://${styles.backgroundImage.replace(/\\/g, '/')}`;
        element.style.backgroundImage = `url('${imageUrl}')`;
        element.style.backgroundSize = 'cover';
        element.style.backgroundPosition = 'center';
        element.style.backgroundRepeat = 'no-repeat';
    } else {
        element.style.backgroundImage = 'none';
    }

    const noteIcon = element.querySelector('.node-note-icon');
    if (noteIcon) {
        noteIcon.style.display = nodeData.note && nodeData.note.trim() !== '' ? 'block' : 'none';
    }

    const textEl = element.querySelector('.node-text');
    const backgroundContentEl = element.querySelector('.node-background-content');

    if (styles.titlePosition === 'custom') {
        textEl.style.display = 'none';
        backgroundContentEl.style.display = 'none';
        // Capture existing custom element rects so we can preserve absolute sizes/positions
        const existingRects = {};
        element.querySelectorAll('.custom-element').forEach(el => {
            try {
                existingRects[el.id] = {
                    left: parseFloat(el.style.left) || el.offsetLeft || 0,
                    top: parseFloat(el.style.top) || el.offsetTop || 0,
                    width: parseFloat(el.style.width) || el.offsetWidth || 0,
                    height: parseFloat(el.style.height) || el.offsetHeight || 0
                };
            } catch (e) { /* ignore */ }
        });

        // Remove existing DOM elements and recreate, but pass restored rects to preserve sizing
        element.querySelectorAll('.custom-element').forEach(el => el.remove());
        nodeData.customElements.forEach(elData => {
            // Attach temporary restored rect if available
            if (existingRects[elData.id]) {
                elData._restoredRect = existingRects[elData.id];
            }
            window.createCustomElementDOM(elData, element);
            // Clean up temporary helper after creation
            if (elData._restoredRect) delete elData._restoredRect;
        });
    } else {
        textEl.style.display = 'block';
        element.querySelectorAll('.custom-element').forEach(el => el.remove());
        textEl.textContent = nodeData.text;

        if (styles.contentMode === 'secondaryText') {
            backgroundContentEl.style.display = 'block';
            backgroundContentEl.innerHTML = nodeData.secondaryText;
            backgroundContentEl.style.color = styles.secondaryTextColor;
            backgroundContentEl.style.backgroundColor = styles.secondaryBackgroundColor;
            backgroundContentEl.setAttribute('contenteditable', 'true');
            textEl.style.cursor = 'text';
            // Dodaj klasę editing-text na czas edycji custom elementu
            if (textEl.classList.contains('custom-element-text')) {
                const customEl = textEl.closest('.custom-element');
                if (customEl) customEl.classList.add('editing-text');
            }
            textEl.focus();
        } else {
            backgroundContentEl.style.display = 'none';
            backgroundContentEl.setAttribute('contenteditable', 'false');
        }
    }
};

function updateConnectionLabel(connection, name) {
    if (name !== null) {
        connection.label = name;
        if (!connection.labelElement) {
            const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            text.setAttribute('fill', '#333');
            text.setAttribute('text-anchor', 'middle');
            text.setAttribute('dy', '-8');
            text.style.pointerEvents = 'none';
            svg.appendChild(text);
            connection.labelElement = text;
        }
        connection.labelElement.textContent = name;
        applyConnectionLabelStyles(connection);
        updateLinePosition(connection);
    }
}

const DEFAULT_STYLES = {
    backgroundColor: '#ffffff',
    borderColor: '#333333',
    color: '#000000',
    borderWidth: 2,
    borderStyle: 'solid',
    shape: 'rectangle',
    backgroundImage: null,
    backgroundType: 'image',
    titlePosition: 'custom',
    contentMode: 'background',
    secondaryTextColor: '#333333',
    secondaryBackgroundColor: 'transparent'
};

const DEFAULT_CONNECTION_STYLES = {
    color: '#555555',
    arrowStart: 'none',
    arrowEnd: 'none',
    strokeWidth: 2,
    arrowSize: 6,
    zIndex: 5, // domyślnie między warstwami (węzły zaczynają od 10)
    fontColor: '#333333',
    fontSize: 14,
    fontWeight: 'normal',
    zIndex: 1 // Domyślna wartość, linie będą nad węzłami
};

const DEFAULT_CUSTOM_TEXT_STYLES = {
    color: '#000000',
    fontSize: 14,
    backgroundColor: '#ffffff',
    backgroundOpacity: 1,
    borderColor: '#cccccc',
    borderWidth: 0,
    borderStyle: 'none',
    fontWeight: 'normal',
    fontStyle: 'normal',
    textDecoration: 'none',
    textAlign: 'left'
};

const DEFAULT_CUSTOM_IMAGE_STYLES = {
    borderColor: '#cccccc',
    borderWidth: 1,
    borderStyle: 'dashed'
};

window.createConnection = function(startNode, endNode) {
    const connection = {
        id: `conn-${connectionIdCounter++}`,
        from: startNode.id,
        to: endNode.id,
        styles: { ...DEFAULT_CONNECTION_STYLES }
    };
    window.connections.push(connection);
    updateLinePosition(connection);
    applyConnectionStyles(connection);
    markUnsavedChanges(); // Mark that we have unsaved changes
    return connection;
}


document.addEventListener('DOMContentLoaded', () => {
    // Toast Notification System
    const toastContainer = document.getElementById('toast-container');
    
    window.showToast = function(message, type = 'info', duration = 4000) {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        // Create message element with tooltip
        const messageEl = document.createElement('div');
        messageEl.className = 'toast-message';
        messageEl.textContent = message;
        
        // Create tooltip for truncated text
        const tooltip = document.createElement('span');
        tooltip.className = 'toast-tooltip';
        tooltip.textContent = message;
        
        // Create close button
        const closeBtn = document.createElement('button');
        closeBtn.className = 'toast-close';
        closeBtn.innerHTML = '&times;';
        closeBtn.onclick = (e) => {
            e.stopPropagation();
            hideToast(toast);
        };
        
        // Add elements to toast
        messageEl.appendChild(tooltip);
        toast.appendChild(messageEl);
        toast.appendChild(closeBtn);
        
        // Add click to expand/collapse
        messageEl.addEventListener('click', (e) => {
            e.stopPropagation();
            messageEl.classList.toggle('expanded');
            // Reset auto-hide timer when interacting
            resetAutoHide(toast, duration);
        });
        
        // Keep toast visible on hover
        toast.addEventListener('mouseenter', () => {
            clearTimeout(toast.hideTimeout);
        });
        
        toast.addEventListener('mouseleave', () => {
            if (duration > 0) {
                startAutoHide(toast, duration);
            }
        });
        
        // Add to container and show
        toastContainer.appendChild(toast);
        setTimeout(() => toast.classList.add('show'), 10);
        
        // Auto-hide if duration is specified
        if (duration > 0) {
            startAutoHide(toast, duration);
        }
        
        // Function to start auto-hide timer
        function startAutoHide(toast, duration) {
            clearTimeout(toast.hideTimeout);
            toast.hideTimeout = setTimeout(() => {
                hideToast(toast);
            }, duration);
        }
        
        // Function to reset auto-hide timer
        function resetAutoHide(toast, duration) {
            clearTimeout(toast.hideTimeout);
            if (duration > 0) {
                startAutoHide(toast, duration);
            }
        }
        
        // Function to hide toast with animation
        function hideToast(toast) {
            if (!toast.classList.contains('show')) return;
            
            toast.classList.add('hide');
            setTimeout(() => {
                if (toast.parentElement) {
                    toast.remove();
                }
            }, 300);
        }
    };
    
    // Title Bar and Window Controls
    const titleBarProjectName = document.getElementById('title-bar-project-name');
    const minimizeBtn = document.getElementById('minimize-btn');
    const maximizeBtn = document.getElementById('maximize-btn');
    const closeBtn = document.getElementById('close-btn');
    const exitDialog = document.getElementById('exit-dialog');
    const exitSaveBtn = document.getElementById('exit-save-btn');
    const exitNoSaveBtn = document.getElementById('exit-no-save-btn');
    const exitCancelBtn = document.getElementById('exit-cancel-btn');
    
    // Update project name in title bar
    window.updateTitleBar = function(projectName) {
        if (titleBarProjectName) {
            titleBarProjectName.textContent = projectName || 'MaindMap';
        }
    };
    
    // Window control handlers
    if (minimizeBtn) {
        minimizeBtn.addEventListener('click', async () => {
            await ipcRenderer.invoke('window-minimize');
        });
    }
    
    if (maximizeBtn) {
        maximizeBtn.addEventListener('click', async () => {
            await ipcRenderer.invoke('window-maximize');
            // Update maximize button icon
            const isMaximized = await ipcRenderer.invoke('window-is-maximized');
            const icon = maximizeBtn.querySelector('i');
            if (icon) {
                icon.className = isMaximized ? 'fas fa-window-restore' : 'fas fa-window-maximize';
            }
        });
    }
    
    if (closeBtn) {
        closeBtn.addEventListener('click', async () => {
            // If no project is open yet or there are no unsaved changes, close immediately
            if (!currentProjectPath || !hasUnsavedChanges) {
                await ipcRenderer.invoke('window-close');
                return;
            }
            // Otherwise, show exit dialog to ask about saving changes
            showExitDialog();
        });
    }
    
    // Exit dialog functions
    function showExitDialog() {
        if (exitDialog) {
            exitDialog.classList.add('show');
        }
    }
    
    function hideExitDialog() {
        if (exitDialog) {
            exitDialog.classList.remove('show');
        }
    }
    
    // Exit dialog button handlers
    if (exitSaveBtn) {
        exitSaveBtn.addEventListener('click', async () => {
            hideExitDialog();
            // Save project first
            const saved = await saveMap();
            if (saved !== false) { // Allow undefined (no project) or true (saved)
                await ipcRenderer.invoke('window-close');
            } else {
                if (window.showToast) {
                    window.showToast('Nie udało się zapisać projektu', 'error');
                }
            }
        });
    }
    
    if (exitNoSaveBtn) {
        exitNoSaveBtn.addEventListener('click', async () => {
            hideExitDialog();
            await ipcRenderer.invoke('window-close');
        });
    }
    
    if (exitCancelBtn) {
        exitCancelBtn.addEventListener('click', () => {
            hideExitDialog();
        });
    }
    
    // Close dialog when clicking outside
    if (exitDialog) {
        exitDialog.addEventListener('click', (e) => {
            if (e.target === exitDialog) {
                hideExitDialog();
            }
        });
    }
    
    // Track mouse position for paste operations
    document.addEventListener('mousemove', (e) => {
        window.lastMousePosition = { x: e.clientX, y: e.clientY };
    });

    // Keyboard shortcuts for window controls
    document.addEventListener('keydown', (e) => {
        // Handle Delete key for deleting selected nodes or custom elements
        if (e.key === 'Delete') {
            e.preventDefault();
            
            // Check if we are in layout editing mode first
            const globalLayoutEditBtn = document.getElementById('global-layout-edit-btn');
            const isGlobalLayoutMode = globalLayoutEditBtn && globalLayoutEditBtn.classList.contains('active');
            
            if (isGlobalLayoutMode || document.querySelector('.node.layout-editing')) {
                // In layout editing mode - try to delete selected custom element
                const selectedCustomElement = document.querySelector('.custom-element.selected');
                if (selectedCustomElement) {
                    const nodeEl = selectedCustomElement.closest('.node');
                    if (nodeEl) {
                        const nodeData = nodes.find(n => n.id === nodeEl.id);
                        if (nodeData) {
                            // Remove the custom element from the node data
                            const index = nodeData.customElements.findIndex(ce => ce.id === selectedCustomElement.id);
                            if (index !== -1) {
                                        // Use undoable command when undo/redo manager is available
                                        if (window.undoRedoManager && window.DeleteCustomElementCommand) {
                                            const delCmd = new window.DeleteCustomElementCommand(nodeEl.id, selectedCustomElement.id);
                                            window.undoRedoManager.execute(delCmd);
                                        } else {
                                            nodeData.customElements.splice(index, 1);
                                            // Remove the DOM element
                                            selectedCustomElement.remove();
                                            markUnsavedChanges();
                                        }
                                    }
                        }
                    }
                }
            } else if (selectedNodes.size > 0) {
                // Not in layout editing mode - delete selected nodes as usual
                window.deleteSelectedNodes();
            }
        }
        
        // Handle Ctrl+Shift+V for pasting nodes at mouse position
        if (e.ctrlKey && e.shiftKey && (e.key === 'V' || e.key === 'v')) {
            e.preventDefault();
            // Get current mouse position if available, otherwise use center of screen
            const mousePos = window.lastMousePosition || { x: window.innerWidth / 2, y: window.innerHeight / 2 };
            window.pasteNodesAtPosition(mousePos.x, mousePos.y);
        }
        
        if (e.ctrlKey || e.metaKey) {
            switch (e.key) {
                case 'w':
                case 'W':
                    e.preventDefault();
                    showExitDialog();
                    break;
                case 'm':
                case 'M':
                    if (e.shiftKey) {
                        e.preventDefault();
                        ipcRenderer.invoke('window-minimize');
                    }
                    break;
            }
        }
    });
    
    // Przypisanie elementów DOM do globalnych zmiennych
    canvas = document.getElementById('canvas');
    addNodeBtn = document.getElementById('add-node-btn');
    viewport = document.getElementById('viewport');
    copyStyleBtn = document.getElementById('copy-style-btn');
    toggleCopyModeBtn = document.getElementById('toggle-copy-mode-btn');
    copyOptionsContainer = document.getElementById('copy-options-container');
    copySizeBtn = document.getElementById('copy-size-btn');
    copyLayoutBtn = document.getElementById('copy-layout-btn');
    copyContentBtn = document.getElementById('copy-content-btn');
    gridToggleBtn = document.getElementById('grid-toggle-btn');
    gridInputsContainer = document.getElementById('grid-inputs-container');
    snapToggleBtn = document.getElementById('snap-toggle-btn');
    snapOptionsContainer = document.getElementById('snap-options-container');
    gridXInput = document.getElementById('grid-x-input');
    gridYInput = document.getElementById('grid-y-input');
    svg = document.getElementById('connector-svg');
    // Pojedyncza warstwa dla wszystkich połączeń
    const connectionsGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    connectionsGroup.id = 'connections-container';
    svg.appendChild(connectionsGroup);
    window.connectionsContainer = connectionsGroup;

    alignVerticalBtn = document.getElementById('align-vertical-btn');
    alignHorizontalBtn = document.getElementById('align-horizontal-btn');
    contextualToolbarSeparator = document.getElementById('contextual-toolbar-separator');

    // Sidebar elements
    explorerBtn = document.getElementById('explorer-btn');
    searchBtn = document.getElementById('search-btn');
    extensionsBtn = document.getElementById('extensions-btn');
    settingsBtn = document.getElementById('settings-btn');
    sidebarViewContainer = document.getElementById('sidebar-view-container');
    sidebarContent = document.getElementById('sidebar-content');
    sidebarHeader = document.getElementById('sidebar-header');
    sidebarTitle = document.getElementById('sidebar-title');
    sidebarCloseBtn = document.getElementById('sidebar-close-btn');
    sidebarResizer = document.getElementById('sidebar-resizer');
    // --- Sidebar functionality ---
    let activeSidebarButton = null;
    let isResizingSidebar = false;
    const minSidebarWidth = 200;
    const maxSidebarWidth = 500;

    function openSidebar(buttonId) {
        sidebarViewContainer.classList.add('open');
        document.body.classList.add('sidebar-open');
        // Deactivate all activity bar buttons
        document.querySelectorAll('#activity-bar button').forEach(btn => btn.classList.remove('active'));
        // Activate the clicked button
        document.getElementById(buttonId).classList.add('active');

        // Hide all sidebar views
        document.querySelectorAll('.sidebar-view').forEach(view => view.classList.remove('active'));
        // Show the selected sidebar view
        const viewId = buttonId.replace('-btn', '-view');
        const selectedView = document.getElementById(viewId);
        if (selectedView) {
            selectedView.classList.add('active');
            sidebarTitle.textContent = document.getElementById(buttonId).title;
        }
    }

    function closeSidebar() {
        sidebarViewContainer.classList.remove('open');
        document.body.classList.remove('sidebar-open');
        document.querySelectorAll('#activity-bar button').forEach(btn => btn.classList.remove('active'));
        // Usuń styl szerokości, aby umożliwić ponowne ukrycie panelu
        sidebarViewContainer.style.width = '';
    }

    // Global function to refresh image gallery cache and UI if it's currently open
    window.refreshImageGallery = async function() {
        // Always refresh the image cache
        await preloadImageList();
        
        const imageSearchView = document.getElementById('image-search-view');
        const isImageSearchOpen = imageSearchView && imageSearchView.classList.contains('active');
        
        if (isImageSearchOpen) {
            console.log('Refreshing image gallery UI...');
            openImageGallerySidebar();
        }
    };

    // Event listeners for activity bar buttons
    explorerBtn.addEventListener('click', () => {
        if (sidebarViewContainer.classList.contains('open') && explorerBtn.classList.contains('active')) {
            closeSidebar();
        } else {
            openSidebar('explorer-btn');
        }
    });
    searchBtn.addEventListener('click', () => {
        if (sidebarViewContainer.classList.contains('open') && searchBtn.classList.contains('active')) {
            closeSidebar();
        } else {
            openSidebar('search-btn');
        }
    });
    const templatesBtn = document.getElementById('templates-btn');
    templatesBtn.addEventListener('click', () => {
        if (sidebarViewContainer.classList.contains('open') && templatesBtn.classList.contains('active')) {
            closeSidebar();
        } else {
            openSidebar('templates-btn');
            // Load templates when opening the view
            if (typeof loadTemplates === 'function') {
                loadTemplates();
            }
        }
    });

    const templatesBtn2 = document.getElementById('templates-btn-2');
    templatesBtn2.addEventListener('click', () => {
        if (sidebarViewContainer.classList.contains('open') && templatesBtn2.classList.contains('active')) {
            closeSidebar();
        } else {
            openSidebar('templates-btn-2');
            // Load templates when opening the view
            if (typeof loadTemplates2 === 'function') {
                loadTemplates2();
            }
        }
    });
    settingsBtn.addEventListener('click', () => {
        if (sidebarViewContainer.classList.contains('open') && settingsBtn.classList.contains('active')) {
            closeSidebar();
        } else {
            openSidebar('settings-btn');
        }
    });

    // Removed old image search button event listener

    sidebarCloseBtn.addEventListener('click', closeSidebar);

    let resizeSidebarStart = { x: 0, width: 0 };

    // Sidebar Resizer
    sidebarResizer.addEventListener('mousedown', (e) => {
        e.preventDefault();
        isResizingSidebar = true;
        resizeSidebarStart.x = e.clientX;
        resizeSidebarStart.width = sidebarViewContainer.offsetWidth;
        document.body.style.cursor = 'ew-resize';
        canvas.style.pointerEvents = 'none'; // Zapobiegaj przechwytywaniu zdarzeń przez canvas

        const stopResizing = () => {
            isResizingSidebar = false;
            document.body.style.cursor = '';
            canvas.style.pointerEvents = 'auto'; // Przywróć zdarzenia dla canvas
            document.removeEventListener('mousemove', resizeSidebar);
            document.removeEventListener('mouseup', stopResizing);
        };

        document.addEventListener('mousemove', resizeSidebar);
        document.addEventListener('mouseup', stopResizing);
    });

    // (removed duplicate handler; hide logic is integrated in the main canvas mousedown listener)

    function resizeSidebar(e) {
        if (!isResizingSidebar) return;
        const dx = e.clientX - resizeSidebarStart.x;
        let newWidth = resizeSidebarStart.width + dx;
        newWidth = Math.max(minSidebarWidth, Math.min(newWidth, maxSidebarWidth));
        sidebarViewContainer.style.width = `${newWidth}px`;
    }

    async function openImageGallerySidebar() {
    // Use gallery view for images, not old image search view
    const imageGalleryView = document.getElementById('templates-view'); // fallback to gallery
        
        // Store current collapse states before refresh
        const currentCollapseStates = {};
        const existingHeaders = imageGalleryView.querySelectorAll('.image-section-header');
        existingHeaders.forEach(header => {
            const isCurrentProject = header.classList.contains('current-project-header');
            const key = isCurrentProject ? 'currentProject' : 'otherProjects';
            const container = header.nextElementSibling;
            currentCollapseStates[key] = container ? container.classList.contains('collapsed') : false;
        });
        
        // Check if images are cached, if not preload them
        if (!imageCache.isLoaded) {
            imageGalleryView.innerHTML = '<div class="loading-message">Ładowanie obrazków...</div>';
            await preloadImageList();
        }
        
        // Use cached images
        const { currentProject, otherProjects } = getCachedImages();
        
        try {
            if (currentProject.length === 0 && otherProjects.length === 0) {
                imageGalleryView.innerHTML = '<p class="no-images-message">Brak obrazków w folderze store.</p>';
                return;
            }

            // Use DocumentFragment for efficient DOM manipulation
            const fragment = document.createDocumentFragment();
            
            // Create sections efficiently
            if (currentProject.length > 0) {
                const section = createImageSection(
                    'current-project', 
                    `Obecny projekt (${currentProject.length})`, 
                    currentProject, 
                    currentCollapseStates.currentProject
                );
                fragment.appendChild(section);
            }
            
            if (otherProjects.length > 0) {
                const section = createImageSection(
                    'other-projects', 
                    `Inne projekty (${otherProjects.length})`, 
                    otherProjects, 
                    currentCollapseStates.otherProjects
                );
                fragment.appendChild(section);
            }
            
            // Single DOM update
            imageGalleryView.innerHTML = '';
            imageGalleryView.appendChild(fragment);
            
            // Setup optimized lazy loading
            setupOptimizedLazyLoading(imageGalleryView);
            
        } catch (error) {
            console.error('Błąd podczas ładowania obrazków:', error);
            imageGalleryView.innerHTML = '<p>Błąd podczas ładowania obrazków.</p>';
        }
    }

    // Optimized function to create image sections
    function createImageSection(sectionType, headerText, imagePaths, isCollapsed) {
        const section = document.createElement('div');
        section.classList.add('image-section');
        
        // Create header
        const header = document.createElement('div');
        header.classList.add('image-section-header', `${sectionType}-header`);
        
        const textSpan = document.createElement('span');
        textSpan.textContent = headerText;
        textSpan.classList.add('header-text');
        
        const collapseIcon = document.createElement('span');
        collapseIcon.classList.add('collapse-icon');
        collapseIcon.innerHTML = isCollapsed ? '▶' : '▼';
        
        header.appendChild(textSpan);
        header.appendChild(collapseIcon);
        
        // Create container
        const container = document.createElement('div');
        container.classList.add('image-gallery-grid');
        
        // Apply collapsed state
        if (isCollapsed) {
            container.classList.add('collapsed');
            header.classList.add('collapsed');
            section.classList.add('collapsed-section');
        }
        
        // Batch create image elements using DocumentFragment
        const imageFragment = document.createDocumentFragment();
        imagePaths.forEach(imagePath => {
            const imgWrapper = createOptimizedImageWrapper(imagePath, sectionType);
            imageFragment.appendChild(imgWrapper);
        });
        container.appendChild(imageFragment);
        
        // Add collapse functionality
        header.addEventListener('click', () => {
            const wasCollapsed = container.classList.contains('collapsed');
            container.classList.toggle('collapsed');
            header.classList.toggle('collapsed');
            section.classList.toggle('collapsed-section', !wasCollapsed);
            collapseIcon.innerHTML = wasCollapsed ? '▼' : '▶';
        });
        
        section.appendChild(header);
        section.appendChild(container);
        
        return section;
    }

    // Optimized image wrapper creation
    function createOptimizedImageWrapper(imagePath, category) {
        const imgWrapper = document.createElement('div');
        imgWrapper.classList.add('image-gallery-item', `${category}-item`);

        const img = document.createElement('img');
        img.dataset.src = `project-asset://${imagePath.replace(/\\/g, '/')}`;
        img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'; // Placeholder
        img.alt = imagePath.split(/[\\/]/).pop(); // Extract filename
        img.title = imagePath; // Full path on hover
        img.draggable = true;
        img.classList.add('lazy-load');
        img.loading = 'lazy'; // Native lazy loading as fallback

        // Use passive event listeners for better performance
        img.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/x-mindmap-image-path', imagePath);
            e.dataTransfer.effectAllowed = 'copy';
        }, { passive: true });

        imgWrapper.appendChild(img);
        return imgWrapper;
    }

    // Optimized lazy loading setup
    function setupOptimizedLazyLoading(container) {
        const lazyLoadImages = container.querySelectorAll('img.lazy-load');
        
        if ('IntersectionObserver' in window) {
            // Use optimized intersection observer settings
            const imageObserver = new IntersectionObserver((entries, observer) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        const image = entry.target;
                        // Preload image to avoid layout shift
                        const tempImg = new Image();
                        tempImg.onload = () => {
                            image.src = image.dataset.src;
                            image.classList.remove('lazy-load');
                            observer.unobserve(image);
                        };
                        tempImg.onerror = () => {
                            // Handle error gracefully
                            image.classList.remove('lazy-load');
                            observer.unobserve(image);
                        };
                        tempImg.src = image.dataset.src;
                    }
                });
            }, {
                rootMargin: '50px', // Load images 50px before they come into view
                threshold: 0.1
            });

            lazyLoadImages.forEach(image => {
                imageObserver.observe(image);
            });
        } else {
            // Fallback: load visible images immediately
            lazyLoadImages.forEach(image => {
                image.src = image.dataset.src;
                image.classList.remove('lazy-load');
            });
        }
    }

    // --- Tworzenie węzłów ---
    addNodeBtn.addEventListener('click', () => {
        const worldCoords = screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
        // If undo/redo manager and command exist, execute via command so it becomes undoable
        if (window.CreateNodeCommand && window.undoRedoManager) {
            const cmd = new window.CreateNodeCommand(worldCoords.x, worldCoords.y);
            window.undoRedoManager.execute(cmd);
            // Try to select the newly created node for better UX
            try {
                if (cmd.createdNode && cmd.createdNode.id) {
                    clearSelection();
                    const el = document.getElementById(cmd.createdNode.id);
                    if (el) selectNode(el);
                }
            } catch (e) { /* ignore selection errors */ }
        } else {
            createNode(worldCoords.x, worldCoords.y);
        }
    });

    window.createNode = function(x, y, initialData = {}) {
        let finalX = x;
        let finalY = y;
        if (isGridActive && isSnapActive && !initialData) {
            finalX = window.snapToGrid(x, gridX);
            finalY = window.snapToGrid(y, gridY);
        }

        // Use provided zIndex from loaded data, or generate a new one
        const newZIndex = initialData.zIndex !== undefined ? initialData.zIndex : ++topNodeZ;
        // Ensure the global counter is up-to-date to prevent future collisions
        if (initialData.zIndex !== undefined) {
            topNodeZ = Math.max(topNodeZ, initialData.zIndex);
        }

        const nodeEl = document.createElement('div');
        nodeEl.classList.add('node');
        // Use predefined ID if provided, otherwise generate a new one
        nodeEl.id = (initialData && initialData.id) ? initialData.id : `node-${nodeIdCounter}`;
        nodeEl.style.left = `${finalX}px`;
        nodeEl.style.top = `${finalY}px`;
        nodeEl.style.zIndex = newZIndex;

        const textEl = document.createElement('div');
        textEl.classList.add('node-text');
        textEl.addEventListener('mouseenter', showTitleTooltip);
        textEl.addEventListener('mouseleave', hideTitleTooltip);
        nodeEl.appendChild(textEl);

        const backgroundContentEl = document.createElement('div');
        backgroundContentEl.classList.add('node-background-content');
        backgroundContentEl.setAttribute('contenteditable', 'false');
        backgroundContentEl.addEventListener('blur', (e) => {
            const nodeData = nodes.find(n => n.id === nodeEl.id);
            if (nodeData && nodeData.styles.contentMode === 'secondaryText') {
                nodeData.secondaryText = e.target.innerHTML;
            }
        });
        nodeEl.appendChild(backgroundContentEl);

        const nodeData = {
            id: nodeEl.id,
            x: finalX,
            y: finalY,
            element: nodeEl,
            connections: [],
            note: initialData ? initialData.note : '',
            secondaryText: initialData ? initialData.secondaryText : 'Dodatkowy tekst...',
            text: initialData ? initialData.text : 'Nowy węzeł',
            styles: initialData ? { ...DEFAULT_STYLES, ...initialData.styles } : { ...DEFAULT_STYLES },
            customElements: initialData && initialData.customElements ? JSON.parse(JSON.stringify(initialData.customElements)) : [],
            zIndex: newZIndex,
            isLocked: initialData.isLocked || false
        };

        if (nodeData.isLocked) {
            nodeEl.classList.add('locked');
        }

        // Assign node type: prefer explicit initialData.type, otherwise derive from customElements or fallback to 'node'
        try {
            let assignedType = 'node';
            if (initialData && initialData.type) {
                assignedType = initialData.type;
            } else if (initialData && Array.isArray(initialData.customElements) && initialData.customElements.length > 0) {
                const mainKind = initialData.customElements[0].type;
                if (mainKind) {
                    const isChild = initialData.nested === 'child' || initialData.isChild || (initialData.type && initialData.type.startsWith('node-child'));
                    assignedType = isChild ? `node-child-${mainKind}` : `node-${mainKind}`;
                }
            }
            nodeData.type = assignedType;
            nodeEl.dataset.nodeType = assignedType;
        } catch (e) {
            nodeData.type = 'node';
            nodeEl.dataset.nodeType = 'node';
        }

        // Lokalna historia dla tego noda (używana w trybie edycji układu)
        nodeData.localUndoStack = [];
        nodeData.localRedoStack = [];

        textEl.textContent = nodeData.text;

        if (nodeData.customElements.length > 0) {
            nodeData.customElements.forEach((el, index) => {
                el.id = `custom-${nodeData.id}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}-${index}`;
            });
        }

        if (initialData?.styles?.width) nodeEl.style.width = `${initialData.styles.width}px`;
        if (initialData?.styles?.height) nodeEl.style.height = `${initialData.styles.height}px`;

        const noteIcon = document.createElement('i');
        noteIcon.className = 'fa-solid fa-note-sticky node-note-icon';
        noteIcon.style.display = 'none';
        noteIcon.style.zIndex = '15';
        noteIcon.addEventListener('click', onNoteIconClick);
        nodeEl.appendChild(noteIcon);

        const handle = document.createElement('div');
        handle.classList.add('connection-handle');
        nodeEl.appendChild(handle);

        const resizeHandle = document.createElement('div');
        resizeHandle.classList.add('resize-handle');
        nodeEl.appendChild(resizeHandle);

        const dragHandle = document.createElement('div');
        dragHandle.classList.add('drag-handle');
        dragHandle.title = 'Przesuń węzeł';
        nodeEl.appendChild(dragHandle);

        console.log('Creating node with ID:', nodeData.id, 'at position:', nodeData.x, nodeData.y);
        nodes.push(nodeData);
        viewport.appendChild(nodeEl);
        applyStylesToElement(nodeEl, nodeData);
        // Only increment nodeIdCounter when we generated a new ID
        if (!(initialData && initialData.id)) {
            nodeIdCounter++;
        }

        handle.addEventListener('mousedown', onConnectionHandleMouseDown);
        resizeHandle.addEventListener('mousedown', onResizeHandleMouseDown);
        nodeEl.addEventListener('mousedown', onMouseDown);
        nodeEl.addEventListener('dragover', onNodeDragOver);
        nodeEl.addEventListener('dblclick', onNodeDoubleClick);
        nodeEl.addEventListener('dragleave', onNodeDragLeave);
        nodeEl.addEventListener('drop', onNodeDrop);
        nodeEl.addEventListener('dragover', onLayoutComponentDragOver);
        nodeEl.addEventListener('dragleave', onLayoutComponentDragLeave);
        nodeEl.addEventListener('drop', onLayoutComponentDrop);
        
        console.log('Node created and event listeners attached for ID:', nodeData.id);

        markUnsavedChanges(); // Mark that we have unsaved changes
        return nodeData;
    }

    function enableTextEditing(textEl) {
        textEl.contentEditable = true;
        const nodeEl = textEl.closest('.node');
        if (nodeEl) {
            nodeEl.classList.add('editing-text');
        }
        textEl.focus();
        document.execCommand('selectAll', false, null);

        // Capture initial contents so we can create an undoable command on blur
        const nodeDataAtStart = nodeEl ? nodes.find(n => n.id === nodeEl.id) : null;
        const customElDivAtStart = textEl.closest('.custom-element');
        const oldCustomContent = customElDivAtStart && nodeDataAtStart
            ? (nodeDataAtStart.customElements.find(ce => ce.id === customElDivAtStart.id)?.content || '')
            : null;
        const oldNodeText = (!customElDivAtStart && nodeDataAtStart) ? (nodeDataAtStart.text || '') : null;

        const onBlur = () => {
            textEl.contentEditable = false;
            if (nodeEl) {
                nodeEl.classList.remove('editing-text');
            }
            const nodeData = nodeEl ? nodes.find(n => n.id === nodeEl.id) : null;
            const newText = textEl.textContent;

            if (nodeData) {
                if (customElDivAtStart) {
                    // Edited a custom child element — record via ChangeCustomElementPropsCommand if available
                    const customElData = nodeData.customElements.find(ce => ce.id === customElDivAtStart.id);
                    if (customElData) {
                        const oldContent = oldCustomContent === null ? (customElData.content || '') : oldCustomContent;
                        if (newText !== oldContent) {
                            if (window.ChangeCustomElementPropsCommand && window.undoRedoManager) {
                                const CmdCtor = window.ChangeCustomElementPropsCommand;
                                const cmd = new CmdCtor(nodeData.id, customElDivAtStart.id, { content: oldContent }, { content: newText });
                                window.undoRedoManager.execute(cmd);
                            } else {
                                customElData.content = newText;
                                saveNodeData();
                            }
                        }
                    }
                } else {
                    // Edited the node title
                    const oldText = oldNodeText === null ? (nodeData.text || '') : oldNodeText;
                    if (newText !== oldText) {
                        nodeData.text = newText;
                        saveNodeData();
                    }
                }
            }

            textEl.removeEventListener('blur', onBlur);
            textEl.removeEventListener('keydown', onKeyDown);
        };

        const onKeyDown = (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                textEl.blur();
            }
        };

        textEl.addEventListener('blur', onBlur);
        textEl.addEventListener('keydown', onKeyDown);
    }

    // Make enableTextEditing globally accessible
    window.enableTextEditing = enableTextEditing;

    // Function to save node data (saves entire map)
    function saveNodeData() {
        // In this application, we save the entire map state when any node data changes
        // This ensures consistency across all nodes and connections
        if (currentProjectPath) {
            saveMap();
        }
    }

    // Make saveNodeData globally accessible
    window.saveNodeData = saveNodeData;

    // Function to save node data (saves entire map)
    function saveNodeData() {
        // In this application, we save the entire map state when any node data changes
        // This ensures consistency across all nodes and connections
        if (currentProjectPath) {
            saveMap();
        }
    }

    // Make saveNodeData globally accessible
    window.saveNodeData = saveNodeData;
    
    // Make createNode globally accessible
    window.createNode = createNode;
    
    // Function to paste nodes at a specific position
    window.pasteNodesAtPosition = function(clientX, clientY) {
        try {
            // Debug output
            console.log('Attempting to paste nodes...');
            
            // Get nodes from global clipboard via helper
            let nodesToPaste = [];
            if (typeof window.peekNodes === 'function') {
                nodesToPaste = window.peekNodes();
            } else if (typeof window.globalClipboard !== 'undefined' && window.globalClipboard.hasType(window.globalClipboard.getTypes().NODE)) {
                const clipboardData = window.globalClipboard.peek();
                nodesToPaste = (clipboardData && clipboardData.elements) ? clipboardData.elements : [];
            }
            
            if (nodesToPaste && nodesToPaste.length > 0) {
                console.log('Pasting nodes:', nodesToPaste.length, nodesToPaste);
                // Convert client coordinates to world coordinates
                const worldPos = screenToWorld(clientX, clientY);
                
                // Create and execute paste command through undo/redo manager
                if (typeof window.undoRedoManager !== 'undefined') {
                    console.log('Creating PasteNodesCommand with', nodesToPaste.length, 'nodes to paste at', worldPos);
                    const pasteCommand = new window.PasteNodesCommand(nodesToPaste, worldPos, window.nodes);
                    console.log('Current window.nodes count before paste:', window.nodes.length);
                    window.undoRedoManager.execute(pasteCommand);
                    console.log('Command executed successfully. Checking for created nodes...');
                    
                    // Clear selection and select newly pasted nodes
                    clearSelection();
                    if (pasteCommand.createdNodes && pasteCommand.createdNodes.length > 0) {
                        console.log('Selecting newly created nodes:', pasteCommand.createdNodes);
                        pasteCommand.createdNodes.forEach(node => {
                            const element = document.getElementById(node.id);
                            if (element) {
                                selectNode(element);
                            } else {
                                console.warn('Created node element not found:', node.id);
                            }
                        });
                        
                        // Uwaga: Nie wywołujemy saveNodeData() tutaj - zostanie to zrobione przez system undo/redo
                        showToast(`Wklejono ${pasteCommand.createdNodes.length} węzłów`, 'info');
                        
                        // Sprawdzamy czy operacja jest na stosie undo
                        console.log('Checking undo stack:', window.undoRedoManager.undoStack.length, 'operations');
                    } else {
                        console.warn('No nodes were created during paste operation');
                    }
                } else {
                    console.error('UndoRedoManager not found - this should not happen');
                    showToast('Błąd podczas wklejania: brak menedżera operacji', 'error');
                }
            } else {
                console.warn('No nodes to paste');
            }
        } catch (error) {
            console.error('Error pasting nodes:', error);
            console.error('Error stack:', error.stack);
            showToast('Błąd podczas wklejania węzłów', 'error');
        }
    };

    function onNodeDoubleClick(e) {
        const nodeEl = e.currentTarget;
        const nodeData = nodes.find(n => n.id === nodeEl.id);

        if (nodeData.styles.titlePosition !== 'custom') {
            const textEl = nodeEl.querySelector('.node-text');
            if (textEl) {
                enableTextEditing(textEl);
            }
        }
    }

    function getNodeIntersectionPoint(nodeEl, otherNodeCenter) {
        const nodeData = nodes.find(n => n.id === nodeEl.id);
        if (!nodeData) return null;

        const nodeX = parseFloat(nodeEl.style.left);
        const nodeY = parseFloat(nodeEl.style.top);
        const nodeWidth = nodeEl.offsetWidth;
        const nodeHeight = nodeEl.offsetHeight;
        const nodeCenter = { x: nodeX + nodeWidth / 2, y: nodeY + nodeHeight / 2 };
        const dx = otherNodeCenter.x - nodeCenter.x;
        const dy = otherNodeCenter.y - nodeCenter.y;

        if (dx === 0 && dy === 0) return nodeCenter;

        const shape = nodeData.styles.shape || 'rectangle';

        if (shape === 'ellipse') {
            const a = nodeWidth / 2;
            const b = nodeHeight / 2;
            const t = 1 / Math.sqrt(Math.pow(dx / a, 2) + Math.pow(dy / b, 2));
            return { x: nodeCenter.x + t * dx, y: nodeCenter.y + t * dy };
        } else {
            // Get border radius from computed style
            const style = window.getComputedStyle(nodeEl);
            let borderRadius = parseFloat(style.borderRadius) || 0;
            
            // If border radius is in percentage, convert to pixels
            if (style.borderRadius.includes('%')) {
                const radiusPercent = parseFloat(style.borderRadius) / 100;
                borderRadius = Math.min(nodeWidth, nodeHeight) * radiusPercent;
            }
            
            const halfWidth = nodeWidth / 2;
            const halfHeight = nodeHeight / 2;
            
            // Calculate the angle of the line from center to other node
            const angle = Math.atan2(dy, dx);
            
            // Calculate the intersection point
            if (borderRadius <= 0) {
                // For rectangles without rounded corners
                const tx = Math.abs(dx) > 1e-6 ? halfWidth / Math.abs(dx) : Infinity;
                const ty = Math.abs(dy) > 1e-6 ? halfHeight / Math.abs(dy) : Infinity;
                const t = Math.min(tx, ty);
                return { x: nodeCenter.x + t * dx, y: nodeCenter.y + t * dy };
            } else {
                // For rectangles with rounded corners
                // Adjust the effective size to account for the border radius
                const effectiveHalfWidth = halfWidth - borderRadius * (1 - Math.abs(Math.cos(angle)));
                const effectiveHalfHeight = halfHeight - borderRadius * (1 - Math.abs(Math.sin(angle)));
                
                // Calculate intersection with the effective rectangle
                const tx = Math.abs(dx) > 1e-6 ? effectiveHalfWidth / Math.abs(dx) : Infinity;
                const ty = Math.abs(dy) > 1e-6 ? effectiveHalfHeight / Math.abs(dy) : Infinity;
                const t = Math.min(tx, ty);
                
                // Get the point on the effective rectangle
                const pointOnRect = {
                    x: nodeCenter.x + t * dx,
                    y: nodeCenter.y + t * dy
                };
                
                // If we're in the corner region, adjust the point to be on the rounded corner
                const cornerX = halfWidth - borderRadius;
                const cornerY = halfHeight - borderRadius;
                const absDx = Math.abs(dx);
                const absDy = Math.abs(dy);
                
                // Check if we're in a corner region
                if (absDx > cornerX && absDy > cornerY) {
                    // Calculate the angle within the corner
                    const cornerDx = absDx - cornerX;
                    const cornerDy = absDy - cornerY;
                    const cornerDist = Math.sqrt(cornerDx * cornerDx + cornerDy * cornerDy);
                    
                    if (cornerDist > 0) {
                        // Scale to the edge of the rounded corner
                        const scale = borderRadius / cornerDist;
                        
                        // Adjust the point to be on the rounded corner
                        pointOnRect.x = nodeCenter.x + (dx > 0 ? 1 : -1) * 
                            (cornerX + cornerDx * scale);
                        pointOnRect.y = nodeCenter.y + (dy > 0 ? 1 : -1) * 
                            (cornerY + cornerDy * scale);
                    }
                }
                
                return pointOnRect;
            }
        }
    }

    window.updateLinePosition = function(connection) {
        const fromNode = document.getElementById(connection.from);
        const toNode = document.getElementById(connection.to);

        if (!fromNode || !toNode) return;
        if (!connection.line) createConnectionElements(connection);

        const fromCenter = { x: parseFloat(fromNode.style.left) + fromNode.offsetWidth / 2, y: parseFloat(fromNode.style.top) + fromNode.offsetHeight / 2 };
        const toCenter = { x: parseFloat(toNode.style.left) + toNode.offsetWidth / 2, y: parseFloat(toNode.style.top) + toNode.offsetHeight / 2 };

        const startPoint = getNodeIntersectionPoint(fromNode, toCenter);
        const endPoint = getNodeIntersectionPoint(toNode, fromCenter);

        if (!startPoint || !endPoint) return;

        connection.line.setAttribute('x1', startPoint.x + SVG_OFFSET);
        connection.line.setAttribute('y1', startPoint.y + SVG_OFFSET);
        connection.line.setAttribute('x2', endPoint.x + SVG_OFFSET);
        connection.line.setAttribute('y2', endPoint.y + SVG_OFFSET);

        const midX = (startPoint.x + endPoint.x) / 2;
        const midY = (startPoint.y + endPoint.y) / 2;

        if (connection.handle) {
            connection.handle.setAttribute('cx', midX + SVG_OFFSET);
            connection.handle.setAttribute('cy', midY + SVG_OFFSET);
        }

        if (connection.labelElement) {
            connection.labelElement.setAttribute('x', midX + SVG_OFFSET);
            connection.labelElement.setAttribute('y', midY + SVG_OFFSET);
        }
    }

    // --- Logika zapisu i odczytu ---
    async function newMap() {
        // Check if there are unsaved changes AND there is a currently loaded project
        if (hasUnsavedChanges && currentProjectPath) {
            // Show save prompt
            const userChoice = await showSavePrompt();
            
            // Handle user choice
            if (userChoice === 'save') {
                // If save was successful, continue with creating new project
                // If save failed, cancel the operation
                // The saveMap function already shows error messages
                const success = await saveMap();
                if (!success) return false;
            } else if (userChoice === 'cancel') {
                return false;
            }
        }
        // Create a brand new empty project via main process
        const newPath = await ipcRenderer.invoke('create-empty-project');

        if (newPath) {
            // Set current project context
            currentProjectPath = newPath;
            ipcRenderer.send('set-project-path', currentProjectPath);
            const projectName = path.basename(newPath);
            ipcRenderer.send('set-title', `MaindMap - ${projectName}`);
            if (window.updateTitleBar) {
                window.updateTitleBar(`MaindMap - ${projectName}`);
            }
            
            // Reset UI to a clean slate
            clearCanvas();
            panX = panY = 0;
            scale = 1;
            updateView();

            // Ensure we start clean (no unsaved flag)
            markChangesSaved();

            // Preload image list for the new (empty) project structure
            await preloadImageList();

            return true;
        }
        
        // Return false if user canceled the operation
        return false;
    }

    function clearCanvas() {
        viewport.querySelectorAll('.node').forEach(n => n.remove());
        svg.querySelectorAll('line, circle, text').forEach(el => {
            if (!el.closest('defs')) el.remove();
        });
        nodes = [];
        window.connections = [];
        selectedNodes.clear();
        nodeIdCounter = 0;
        connectionIdCounter = 0;
        topNodeZ = 10;
        updateAlignmentButtonsVisibility();
        markUnsavedChanges(); // Mark that we have unsaved changes
    }

    function recreateStateFromData(data) {
        clearCanvas();
        ipcRenderer.send('set-project-path', currentProjectPath);

        data.nodes.forEach(nodeData => {
            const { element, ...restOfData } = nodeData;
            createNode(parseFloat(element.style.left), parseFloat(element.style.top), restOfData);
        });

        // Update ID counters to avoid future collisions
        // Advance nodeIdCounter past any existing sequential ids (format: node-<number>)
        try {
            let maxSeq = -1;
            nodes.forEach(n => {
                const m = /^node-(\d+)$/.exec(n.id);
                if (m) {
                    const num = parseInt(m[1], 10);
                    if (!isNaN(num)) maxSeq = Math.max(maxSeq, num);
                }
            });
            if (maxSeq >= 0) {
                nodeIdCounter = Math.max(nodeIdCounter, maxSeq + 1);
            } else {
                // Fallback: ensure counter at least nodes.length
                nodeIdCounter = Math.max(nodeIdCounter, nodes.length);
            }
        } catch (e) {
            console.warn('Failed to update nodeIdCounter after load:', e);
        }

        data.connections.forEach(connData => {
            const { line, handle, labelElement, ...restOfData } = connData;
            const newConn = { ...restOfData };
            connections.push(newConn);
            updateLinePosition(newConn);
            applyConnectionStyles(newConn);
            if (newConn.label) {
                updateConnectionLabel(newConn, newConn.label);
            }
        });

        panX = data.view.panX;
        panY = data.view.panY;
        scale = data.view.scale;
        updateView();
    }

    async function saveMap() {
        // Deduplicate nodes by id to prevent saving duplicates
        const seen = new Set();
        const dedupedNodes = [];
        for (const n of nodes) {
            if (!seen.has(n.id)) {
                seen.add(n.id);
                dedupedNodes.push(n);
            }
        }
        const dataToSave = {
            nodes: dedupedNodes.map(n => ({ ...n, element: { style: { left: n.element.style.left, top: n.element.style.top } } })),
            connections: connections.map(c => ({ ...c, line: null, handle: null, labelElement: null })),
            view: { panX, panY, scale }
        };
        const jsonData = JSON.stringify(dataToSave, null, 2);
        if (currentProjectPath) {
            const success = await ipcRenderer.invoke('save-project-dialog', { projectPath: currentProjectPath, data: jsonData });
            if (success) {
                console.log('Projekt zapisany w:', currentProjectPath);
                const projectName = path.basename(currentProjectPath);
                if (window.showToast) {
                    window.showToast(`Projekt "${projectName}" został zapisany`, 'success');
                }
                markChangesSaved(); // Mark changes as saved
            } else {
                if (window.showToast) {
                    window.showToast('Błąd podczas zapisywania projektu', 'error');
                }
            }
        } else {
            const success = await saveMapAs();
            if (success) {
                markChangesSaved(); // Mark changes as saved
            }
        }
    }

    async function saveMapAs() {
        // Deduplicate nodes by id to prevent saving duplicates
        const seen = new Set();
        const dedupedNodes = [];
        for (const n of nodes) {
            if (!seen.has(n.id)) {
                seen.add(n.id);
                dedupedNodes.push(n);
            }
        }
        const dataToSave = {
            nodes: dedupedNodes.map(n => ({ ...n, element: { style: { left: n.element.style.left, top: n.element.style.top } } })),
            connections: connections.map(c => ({ ...c, line: null, handle: null, labelElement: null })),
            view: { panX, panY, scale }
        };
        const jsonData = JSON.stringify(dataToSave, null, 2);
        const newPath = await ipcRenderer.invoke('save-as-project-dialog', jsonData);
        if (newPath) {
            currentProjectPath = newPath;
            ipcRenderer.send('set-project-path', currentProjectPath);
            const projectName = path.basename(newPath);
            ipcRenderer.send('set-title', `MaindMap - ${projectName}`);
            if (window.updateTitleBar) {
                window.updateTitleBar(`MaindMap - ${projectName}`);
            }
            console.log('Projekt zapisany jako nowy w:', newPath);
            await preloadImageList(); // Preload image list automatically
            return true; // Sukces
        }
        return false; // Anulowano
    }

    // Bind Ctrl+S / Cmd+S for Save and Ctrl+Shift+S / Cmd+Shift+S for Save As
    if (!window.__saveHotkeysBound) {
        window.__saveHotkeysBound = true;
        window.addEventListener('keydown', (e) => {
            const isSave = (e.key && e.key.toLowerCase() === 's') && (e.ctrlKey || e.metaKey);
            if (isSave) {
                e.preventDefault();
                if (e.shiftKey) {
                    // Save As
                    saveMapAs();
                } else {
                    // Save
                    saveMap();
                }
            }
        });
    }

    async function loadProject() {
        // Check if there are unsaved changes AND there is a currently loaded project
        if (hasUnsavedChanges && currentProjectPath) {
            // Show save prompt
            const userChoice = await showSavePrompt();
            
            // Handle user choice
            if (userChoice === 'save') {
                // If save was successful, continue with loading new project
                // If save failed, cancel the operation
                // The saveMap function already shows error messages
                const success = await saveMap();
                if (!success) return false;
            } else if (userChoice === 'no-save') {
                // Continue with loading new project without saving
            } else {
                // User canceled the operation
                return false;
            }
        }
        
        const result = await ipcRenderer.invoke('open-project-dialog');
        if (result && result.content && result.projectPath) {
            const data = JSON.parse(result.content);
            currentProjectPath = result.projectPath;
            ipcRenderer.send('set-project-path', currentProjectPath);
            recreateStateFromData(data);
            const projectName = path.basename(result.projectPath);
            ipcRenderer.send('set-title', `MaindMap - ${projectName}`);
            // Update custom title bar
            if (window.updateTitleBar) {
                window.updateTitleBar(`MaindMap - ${projectName}`);
            }
            console.log('Projekt wczytany z:', result.projectPath);
            if (window.showToast) {
                window.showToast(`Projekt "${projectName}" został wczytany`, 'success');
            }
            // Preload image list automatically
            await preloadImageList();
            return true; // Sukces
        }
        // Nie pokazujemy błędu dla anulowania - użytkownik świadomie anulował
        return false; // Anulowano lub błąd
    }

    // Funkcja do ładowania projektu z określonej ścieżki
    async function loadProjectAtPath(projectPath) {
        try {
            // Użyj IPC do otwarcia projektu z określonej ścieżki
            const result = await ipcRenderer.invoke('open-project-at-path', projectPath);
            if (result && result.content && result.projectPath) {
                const data = JSON.parse(result.content);
                currentProjectPath = result.projectPath;
                ipcRenderer.send('set-project-path', currentProjectPath);
                recreateStateFromData(data);
                const projectName = path.basename(result.projectPath);
                ipcRenderer.send('set-title', `MaindMap - ${projectName}`);
                // Update custom title bar
                if (window.updateTitleBar) {
                    window.updateTitleBar(`MaindMap - ${projectName}`);
                }
                console.log('Projekt wczytany z:', result.projectPath);
                if (window.showToast) {
                    window.showToast(`Projekt "${projectName}" został wczytany`, 'success');
                }
                // Preload image list automatically
                await preloadImageList();
                return true; // Sukces
            } else {
                throw new Error('Nie udało się załadować projektu');
            }
        } catch (error) {
            console.error('Błąd podczas ładowania projektu:', error, 'projectPath:', projectPath);
            if (window.showToast) {
                window.showToast(`Nie udało się załadować projektu:\n${projectPath}`, 'error', 7000);
            }
            return false; // Błąd
        }
    }

    window.updateAlignmentButtonsVisibility = function() {
        const display = selectedNodes.size > 1 ? 'inline-block' : 'none';
        alignVerticalBtn.style.display = display;
        alignHorizontalBtn.style.display = display;
        contextualToolbarSeparator.style.display = selectedNodes.size > 1 ? 'block' : 'none';
    }

    // --- Inicjalizacja i Listenery ---
    svg.style.width = `${SVG_SIZE}px`;
    svg.style.height = `${SVG_SIZE}px`;
    svg.style.top = `-${SVG_OFFSET}px`;
    svg.style.left = `-${SVG_OFFSET}px`;

    if (nodes.length === 0) {
        // Calculate the center of the visible canvas area in screen coordinates
        const toolbarHeight = document.getElementById('toolbar').offsetHeight;
        const activityBarWidth = document.getElementById('activity-bar').offsetWidth;

        const canvasRect = canvas.getBoundingClientRect();

        const screenCenterX = canvasRect.left + canvasRect.width / 2;
        const screenCenterY = canvasRect.top + canvasRect.height / 2;

        // Convert screen coordinates to world coordinates
        const worldCoords = screenToWorld(screenCenterX, screenCenterY);
        createNode(worldCoords.x, worldCoords.y);
    }

    toggleCopyModeBtn.addEventListener('click', toggleMasterCopyMode);
    copyContentBtn.addEventListener('click', toggleContentCopyMode);
    copyLayoutBtn.addEventListener('click', toggleLayoutCopyMode);
    copyStyleBtn.addEventListener('click', toggleStyleCopyMode);
    alignVerticalBtn.addEventListener('click', alignNodesVertically);
    alignHorizontalBtn.addEventListener('click', alignNodesHorizontally);
    copySizeBtn.addEventListener('click', toggleSizeCopyMode);
    gridToggleBtn.addEventListener('click', toggleGrid);
    gridXInput.addEventListener('input', updateGridSettings);
    gridYInput.addEventListener('input', updateGridSettings);
    snapToggleBtn.addEventListener('click', toggleSnap);
    snapOptionsContainer.addEventListener('click', handleSnapOptionChange);
    canvas.addEventListener('click', handleSpecialModeClick);

    const globalLayoutEditBtn = document.getElementById('global-layout-edit-btn');
    globalLayoutEditBtn.addEventListener('click', () => {
        const isEditing = globalLayoutEditBtn.classList.toggle('active');
        const allNodes = document.querySelectorAll('.node');
        allNodes.forEach(nodeEl => {
            const nodeData = nodes.find(n => n.id === nodeEl.id);
            if (nodeData && nodeData.styles.titlePosition === 'custom') {
                nodeEl.classList.toggle('layout-editing', isEditing);
            }
        });
    });

    canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const zoomIntensity = 0.1;
        const wheel = e.deltaY < 0 ? 1 : -1;
        const zoom = Math.exp(wheel * zoomIntensity);
        const oldScale = scale;
        scale = Math.max(0.2, Math.min(scale * zoom, 4));
        const canvasRect = canvas.getBoundingClientRect();
        const mouseX = e.clientX - canvasRect.left;
        const mouseY = e.clientY - canvasRect.top;
        panX = mouseX - (mouseX - panX) * (scale / oldScale);
        panY = mouseY - (mouseY - panY) * (scale / oldScale);
        updateView();
    });

    canvas.addEventListener('mousedown', (e) => {
        // Middle mouse button (button 1) is for panning the canvas
        if (e.button === 1) {
            e.preventDefault();
            isPanning = true;
            canvas.classList.add('panning');
            panStart.x = e.clientX - panX;
            panStart.y = e.clientY - panY;
            document.addEventListener('mousemove', onPanMove);
            document.addEventListener('mouseup', onPanEnd, { once: true });
            return; // Exit early for middle button
        }

        // Left mouse button (button 0) is for selection and node interaction
        if (e.button === 0) {
            // If clicking on canvas background (not on a node or other interactive element)
            // And global layout edit button is NOT active
            if (!e.target.closest('.node') && !e.target.closest('#toolbar') && !globalLayoutEditBtn.classList.contains('active')) {
                // Find and disable edit mode for all active nodes
                const editingNodes = document.querySelectorAll('.node.layout-editing');
                editingNodes.forEach(editingNode => {
                    editingNode.classList.remove('layout-editing');
                    // Optionally: hide related edit UI
                    const selectedCustom = editingNode.querySelector('.custom-element.selected');
                    if (selectedCustom) {
                        selectedCustom.classList.remove('selected');
                        hideCustomElementStyleEditor();
                    }
                });
                // Hide the node style editor as we've clicked on canvas background
                try { if (typeof hideStyleEditor === 'function') hideStyleEditor(); } catch (err) { /* ignore */ }
            }

            // If clicking on a node, let the node's own mousedown handler handle it
            if (e.target.closest('.node') || isMasterCopyModeActive) return;
            
            // Otherwise, prepare for potential selection (but don't create box yet)
            isSelecting = true;
            selectionStartPos = { x: e.clientX, y: e.clientY };
            // Don't create selectionBox yet - only create it when there's actual movement
            if (!e.shiftKey) clearSelection();
            document.addEventListener('mousemove', onSelectionMove);
            document.addEventListener('mouseup', onSelectionEnd, { once: true });
        }
        // Jeśli kliknięto lewym przyciskiem myszy na tło canvasu (a nie na węzeł lub inny interaktywny element)
        // I jeśli przycisk globalnej edycji układu NIE jest aktywny
        if (e.button === 0 && !e.target.closest('.node') && !e.target.closest('#toolbar') && !globalLayoutEditBtn.classList.contains('active')) {
            // Znajdź i wyłącz tryb edycji dla wszystkich aktywnych węzłów
            const editingNodes = document.querySelectorAll('.node.layout-editing');
            editingNodes.forEach(editingNode => {
                editingNode.classList.remove('layout-editing');
                // Opcjonalnie: ukryj powiązane UI edycji
                const selectedCustom = editingNode.querySelector('.custom-element.selected');
                if (selectedCustom) {
                    selectedCustom.classList.remove('selected');
                    hideCustomElementStyleEditor();
                }
            });
        }

        if (e.target.closest('.node') || isMasterCopyModeActive) return;
        if (e.button === 0) {
            isSelecting = true;
            selectionStartPos = { x: e.clientX, y: e.clientY };
            selectionBox = document.createElement('div');
            selectionBox.className = 'selection-box';
            document.body.appendChild(selectionBox);
            selectionBox.style.left = `${e.clientX}px`;
            selectionBox.style.top = `${e.clientY}px`;
            selectionBox.style.width = '0px';
            selectionBox.style.height = '0px';
            if (!e.shiftKey) clearSelection();
            document.addEventListener('mousemove', onSelectionMove);
            document.addEventListener('mouseup', onSelectionEnd, { once: true });
        } else if (e.button === 1) {
            e.preventDefault();
            isPanning = true;
            canvas.classList.add('panning');
            panStart.x = e.clientX - panX;
            panStart.y = e.clientY - panY;
            document.addEventListener('mousemove', onPanMove);
            document.addEventListener('mouseup', onPanEnd, { once: true });
        }
    });

    ipcRenderer.on('trigger-new', newMap);
    ipcRenderer.on('trigger-save', saveMap);
    ipcRenderer.on('trigger-save-as', saveMapAs);
    ipcRenderer.on('trigger-open', loadProject);

    // Function to reset the source of a copy operation without exiting the mode
    function resetCopiedSource() {
        // Clear all copied data variables
        clonedNode = null;
        copiedStyle = null;
        copiedSize = null;
        copiedLayout = null;
        copiedContent = null;

        // Remove visual indicator from the source node element
        if (copySourceNodeEl) {
            copySourceNodeEl.classList.remove('copy-source');
            copySourceNodeEl = null;
        }

        // Reset button styles to indicate that a source is no longer selected
        if (toggleCopyModeBtn) toggleCopyModeBtn.classList.remove('has-style');
        if (copyStyleBtn) copyStyleBtn.classList.remove('has-style');
        if (copySizeBtn) copySizeBtn.classList.remove('has-style');
        if (copyLayoutBtn) copyLayoutBtn.classList.remove('has-style');
        if (copyContentBtn) copyContentBtn.classList.remove('has-style');

        console.log('Copied source has been reset.');
    }

    document.addEventListener('contextmenu', (e) => {
        const anyCopyModeActive = isMasterCopyModeActive || isStyleCopyMode || isSizeCopyMode || isLayoutCopyMode || isContentCopyMode;
        const isSourceCopied = !!(clonedNode || copiedStyle || copiedSize || copiedLayout || copiedContent);

        // If a copy mode is active and a source has been selected, right-click should reset the source.
        if (anyCopyModeActive && isSourceCopied) {
            e.preventDefault();
            resetCopiedSource();
            hideContextMenu();
            return;
        }

        const target = e.target;
        const customElementTarget = target.closest('.custom-element');
        const nodeTarget = target.closest('.node');
        const isConnectionHandle = target.classList.contains('connection-mid-handle');
        const isNodeHandle = target.classList.contains('connection-handle');

        if (customElementTarget) {
            const parentNode = customElementTarget.closest('.node');
            if (!parentNode) {
                hideContextMenu();
                return;
            }

            e.preventDefault();

            // First, handle the selection
            if (!selectedNodes.has(parentNode.id) && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
                clearSelection();
                selectNode(parentNode);
            }

            // Check if layout editing mode is active
            const isLayoutEditing = parentNode.classList.contains('layout-editing') || 
                document.getElementById('global-layout-edit-btn').classList.contains('active');

            if (isLayoutEditing) {
                // Deselect any previously selected custom elements
                document.querySelectorAll('.custom-element.selected').forEach(el => el.classList.remove('selected'));
                // Select this custom element
                customElementTarget.classList.add('selected');
                
                // Set this custom element as current context menu target and show custom element menu
                currentContextMenuTarget = customElementTarget;
                currentContextMenuCustomElementTarget = customElementTarget;
                showContextMenu(e.clientX, e.clientY, 'custom-element');
                return;  // Important: return here to prevent showing node menu
            }

            // Keep reference to the custom element that was right-clicked so
            // context menu operations can operate on it when appropriate.
            currentContextMenuCustomElementTarget = customElementTarget;
            // Always use the parent node as the main context menu target
            currentContextMenuTarget = parentNode;
            // Show group menu if multiple nodes are selected, otherwise show node menu
            showContextMenu(e.clientX, e.clientY, selectedNodes.size > 1 ? 'group' : 'node');
        } else if (nodeTarget) {
            e.preventDefault();
            // If node is not in selection and no modifiers pressed, clear selection and select this node
            if (!selectedNodes.has(nodeTarget.id) && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
                clearSelection();
                selectNode(nodeTarget);
            }
            
            currentContextMenuTarget = nodeTarget;
            // No custom element was clicked
            currentContextMenuCustomElementTarget = null;
            // Show group menu if multiple nodes are selected, otherwise show node menu
            showContextMenu(e.clientX, e.clientY, selectedNodes.size > 1 ? 'group' : 'node');
        } else if (isConnectionHandle) {
            e.preventDefault();
            currentContextMenuTarget = target;
            currentContextMenuCustomElementTarget = null;
            showContextMenu(e.clientX, e.clientY, 'connection');
        } else if (!nodeTarget && !isConnectionHandle) {
            e.preventDefault();
            currentContextMenuTarget = { x: e.clientX, y: e.clientY };
            currentContextMenuCustomElementTarget = null;
            showContextMenu(e.clientX, e.clientY, 'canvas');
        } else {
            hideContextMenu();
        }
    });

    document.addEventListener('click', (e) => {
        if (contextMenu && !contextMenu.contains(e.target)) {
            hideContextMenu();
        }
    });

    // --- Drag and Drop z paska bocznego (Układ) ---
    const layoutItems = document.querySelectorAll('#explorer-view .layout-item');
    layoutItems.forEach(item => {
        item.addEventListener('dragstart', (e) => {
            const kind = item.dataset.nodeKind || item.dataset.type || '';
            const nested = item.dataset.nodeNested || 'root';
            // Keep legacy value for compatibility, but also provide explicit kind/nested entries
            e.dataTransfer.setData('application/x-mindmap-layout-item', item.dataset.type || kind);
            e.dataTransfer.setData('application/x-mindmap-layout-item-kind', kind);
            e.dataTransfer.setData('application/x-mindmap-layout-item-nested', nested);
            e.dataTransfer.effectAllowed = 'copy';
        });
    });

    canvas.addEventListener('dragover', (e) => {
        if (e.dataTransfer.types.includes('application/x-mindmap-layout-item')) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
        }
    });

    canvas.addEventListener('drop', async (e) => {
        e.preventDefault();
        const nodeEl = e.target.closest('.node');

        // Handle image drop from gallery
        if (e.dataTransfer.types.includes('text/x-mindmap-image-path')) {
            let imagePath = e.dataTransfer.getData('text/x-mindmap-image-path');
            
            // Sprawdź, czy obraz jest z innego projektu (sprawdzając ścieżkę)
            const isFromOtherProject = imagePath.split('/')[0] !== currentProjectPath.split('\\').pop();
            
            // Jeśli jest z innego projektu, skopiuj go do aktualnego
            if (isFromOtherProject) {
                // Przygotuj dane do skopiowania obrazu
                const imageData = { filePath: path.join(currentProjectPath, '..', imagePath) };
                const originalFileName = path.basename(imagePath);
                
                try {
                    // Skopiuj obraz do aktualnego projektu
                    const newRelativePath = await ipcRenderer.invoke('check-and-save-image', {
                        currentProjectPath,
                        imageData,
                        originalFileName
                    });

                    if (newRelativePath) {
                        // Użyj nowej ścieżki zamiast oryginalnej
                        imagePath = newRelativePath;

                        // Aktualizuj cache obrazów
                        const cachedImages = getCachedImages();
                        const oldIndex = cachedImages.otherProjects.indexOf(imagePath);
                        if (oldIndex !== -1) {
                            cachedImages.otherProjects.splice(oldIndex, 1);
                        }
                        if (!cachedImages.currentProject.includes(newRelativePath)) {
                            cachedImages.currentProject.push(newRelativePath);
                        }

                        // Odśwież widok galerii
                        await preloadImageList();

                        if (window.showToast) {
                            window.showToast('Obraz został skopiowany do aktualnego projektu', 'success');
                        }
                        
                        // Odśwież widok galerii jeśli jest otwarty
                        const templatesView2 = document.getElementById('templates-view-2');
                        if (templatesView2 && templatesView2.classList.contains('active')) {
                            if (typeof loadImages2 === 'function') {
                                loadImages2();
                            }
                        }
                    }
                } catch (error) {
                    console.error('Błąd podczas kopiowania obrazu:', error);
                    if (window.showToast) {
                        window.showToast('Błąd podczas kopiowania obrazu', 'error');
                    }
                    return;
                }
            }

            const newCustomImage = window.createCustomElementData('image', nodeEl ? nodeEl.id : 'canvas');
            newCustomImage.src = imagePath; // Add the image path to the created element data

            if (nodeEl) {
                // Dropped on an existing node
                const nodeData = nodes.find(n => n.id === nodeEl.id);
                if (nodeData) {
                        if (window.undoRedoManager && window.AddCustomElementCommand) {
                            const addCmd = new window.AddCustomElementCommand(nodeData.id, newCustomImage);
                            window.undoRedoManager.execute(addCmd);
                        } else {
                            nodeData.customElements.push(newCustomImage);
                            window.createCustomElementDOM(newCustomImage, nodeEl);
                            if (typeof window.saveNodeData === 'function') window.saveNodeData();
                        }
                }
            } else {
                // Dropped on canvas, create a new node with the image
                const worldCoords = screenToWorld(e.clientX, e.clientY);
                const initialData = {
                    text: '',
                    styles: {
                        ...DEFAULT_STYLES,
                        titlePosition: 'custom',
                        backgroundColor: 'transparent',
                        borderColor: 'transparent',
                        width: 150,
                        height: 120
                    },
                    customElements: [{
                        ...newCustomImage,
                        absoluteWidth: 146, // Dokładna szerokość elementu
                        absoluteHeight: 116, // Dokładna wysokość elementu
                        relativeWidth: 0.973333, // 146/150 (dokładna wartość)
                        relativeHeight: 0.966667, // 116/120 (dokładna wartość)
                        isRelative: true
                    }]
                };
                if (window.CreateNodeCommand && window.undoRedoManager) {
                    const cmd = new window.CreateNodeCommand(worldCoords.x, worldCoords.y, initialData);
                    window.undoRedoManager.execute(cmd);
                    try {
                        if (cmd.createdNode && cmd.createdNode.id) {
                            clearSelection();
                            const el = document.getElementById(cmd.createdNode.id);
                            if (el) selectNode(el);
                        }
                    } catch (e) { /* ignore selection errors */ }
                } else {
                    createNode(worldCoords.x, worldCoords.y, initialData);
                }
            }

            // Odśwież galerię obrazków po dodaniu nowego obrazu
            if (window.refreshImageGallery) {
                window.refreshImageGallery();
            }

            return; // Stop further processing for image drops
        }

        // Existing logic for layout items — read explicit kind/nested if available
        const kind = e.dataTransfer.getData('application/x-mindmap-layout-item-kind') || e.dataTransfer.getData('application/x-mindmap-layout-item');
        const nested = e.dataTransfer.getData('application/x-mindmap-layout-item-nested') || 'root';
        if (!kind) return;

        const worldCoords = screenToWorld(e.clientX, e.clientY);
        let initialData = {};

        if (kind === 'text') {
            initialData = {
                text: '', // Pusty tekst, bo element niestandardowy będzie główną treścią
                styles: {
                    ...DEFAULT_STYLES,
                    titlePosition: 'custom',
                    backgroundColor: 'transparent',
                    borderColor: 'transparent',
                    width: 150, // Domyślna szerokość dla pola tekstowego
                    height: 50  // Domyślna wysokość dla pola tekstowego
                },
                customElements: [{
                    type: 'text',
                    content: 'Nowy tekst',
                    relativeX: 0, relativeY: 0, relativeWidth: 1, relativeHeight: 1,
                    isRelative: true,
                    styles: { ...DEFAULT_CUSTOM_TEXT_STYLES }
                }]
            };
            initialData.type = (nested === 'child') ? 'node-child-text' : 'node-text';
        } else if (kind === 'image') {
            initialData = {
                text: '', // Pusty tekst, bo element niestandardowy będzie główną treścią
                styles: {
                    ...DEFAULT_STYLES,
                    titlePosition: 'custom',
                    backgroundColor: 'transparent',
                    borderColor: 'transparent',
                    width: 150, // Domyślna szerokość dla obrazka
                    height: 120 // Domyślna wysokość dla obrazka
                },
                customElements: [{
                    type: 'image',
                    src: null,
                    relativeX: 0, relativeY: 0, relativeWidth: 146/150, relativeHeight: 116/120,
                    isRelative: true,
                    styles: { ...DEFAULT_CUSTOM_IMAGE_STYLES }
                }]
            };
            // mark node type
            initialData.type = (nested === 'child') ? 'node-child-image' : 'node-image';
        } else if (kind === 'background') {
            // Create a plain node representing a background. Do NOT add internal customElements.
            initialData = {
                text: '',
                styles: {
                    ...DEFAULT_STYLES,
                    titlePosition: 'custom',
                    backgroundColor: 'transparent',
                    borderColor: 'transparent',
                    width: 300,
                    height: 200,
                    // explicit background placeholder (can be set later via editor)
                    backgroundImage: null
                }
            };
            // Mark node type explicitly so createNode won't infer from customElements
            initialData.type = (nested === 'child') ? 'node-child-background' : 'node-background';
            // Ensure background nodes start on layer -1
            initialData.zIndex = -1;
        }

        if (window.CreateNodeCommand && window.undoRedoManager) {
            const cmd = new window.CreateNodeCommand(worldCoords.x, worldCoords.y, initialData);
            window.undoRedoManager.execute(cmd);
            try {
                if (cmd.createdNode && cmd.createdNode.id) {
                    clearSelection();
                    const el = document.getElementById(cmd.createdNode.id);
                    if (el) selectNode(el);
                }
            } catch (e) { /* ignore selection errors */ }
        } else {
            createNode(worldCoords.x, worldCoords.y, initialData);
        }
    });

    // Image Gallery Scrolling Logic removed as it's no longer needed
    // Keep gallery functionality simple without scroll arrows

    const fileMenuBtn = document.getElementById('file-menu-btn');
    let fileMenu = null;

    function showFileMenu() {
        // Jeśli menu jest już otwarte, zamknij je
        if (fileMenu) {
            fileMenu.remove();
            fileMenu = null;
            return;
        }

        const rect = fileMenuBtn.getBoundingClientRect();
        fileMenu = document.createElement('div');
        fileMenu.id = 'file-context-menu';
        fileMenu.className = 'custom-context-menu';
        // Pozycjonowanie menu bezpośrednio pod przyciskiem
        fileMenu.style.top = `${rect.bottom}px`;
        fileMenu.style.left = `${rect.left}px`;

        const menuItems = [
            { label: 'Nowy projekt', action: newMap, icon: 'fa-solid fa-file-circle-plus' },
            { label: 'Otwórz projekt...', action: loadProject, icon: 'fa-solid fa-folder-open' },
            { label: 'Zapisz', action: saveMap, icon: 'fa-solid fa-floppy-disk' },
            { label: 'Zapisz jako...', action: saveMapAs, icon: 'fa-solid fa-file-export' }
        ];

        menuItems.forEach(item => {
            const menuItem = document.createElement('div');
            menuItem.className = 'context-menu-item';
            menuItem.innerHTML = `<i class="${item.icon}"></i><span>${item.label}</span>`;
            menuItem.addEventListener('click', () => {
                item.action(); // Wywołaj akcję przypisaną do elementu menu
                hideFileMenu(); // Zamknij menu po kliknięciu
            });
            fileMenu.appendChild(menuItem);
        });

        document.body.appendChild(fileMenu);
        // Dodaj listener do zamykania menu po kliknięciu poza nim
        document.addEventListener('click', hideFileMenuOnClickOutside, true);
    }

    function hideFileMenu() {
        if (fileMenu) {
            fileMenu.remove();
            fileMenu = null;
            // Usuń listener po zamknięciu menu
            document.removeEventListener('click', hideFileMenuOnClickOutside, true);
        }
    }

    function hideFileMenuOnClickOutside(event) {
        // Sprawdź, czy kliknięcie było poza menu i poza przyciskiem, który je otwiera
        if (fileMenu && !fileMenu.contains(event.target) && !fileMenuBtn.contains(event.target)) {
            hideFileMenu();
        }
    }

    fileMenuBtn.addEventListener('click', (event) => {
        event.stopPropagation(); // Zapobiegaj propagacji zdarzenia, aby nie zamykało menu od razu
        showFileMenu(); // Pokaż/ukryj menu
    });

    // Startup Modal Logic
    const startupModal = document.getElementById('startup-modal');
    const startupNewProjectBtn = document.getElementById('startup-new-project');
    const startupOpenProjectBtn = document.getElementById('startup-open-project');
    const startupOpenLastProjectBtn = document.getElementById('startup-open-last-project');

    // Sprawdź czy istnieje ostatni projekt w configu i pokaż przycisk jeśli tak
    async function checkAndShowLastProjectButton() {
        try {
            // Pobierz zawartość pliku config.json przez IPC
            const config = await ipcRenderer.invoke('get-config');
            if (config && config.lastProject) {
                // Pokaż przycisk i ustaw jego etykietę
                startupOpenLastProjectBtn.classList.remove('hidden');
                
                // Ustaw tekst przycisku z nazwą projektu
                const projectName = path.basename(config.lastProject);
                startupOpenLastProjectBtn.innerHTML = `
                    <i class="fa-solid fa-folder"></i>
                    Otwórz "${projectName}"
                `;
                
                // Ustaw tooltip z pełną ścieżką
                startupOpenLastProjectBtn.title = `Otwórz: ${config.lastProject}`;
            }
        } catch (error) {
            console.warn('Nie udało się załadować config.json lub brak lastProject:', error);
        }
    }

    function showStartupModal() {
        startupModal.classList.remove('hidden');
        // Ukryj główny interfejs
        document.getElementById('toolbar').style.display = 'none';
        document.getElementById('activity-bar').style.display = 'none';
        document.getElementById('canvas').style.pointerEvents = 'none';
        
        // Sprawdź i pokaż przycisk ostatniego projektu
        checkAndShowLastProjectButton();
    }

    function hideStartupModal() {
        startupModal.classList.add('hidden');
        // Pokaż główny interfejs
        document.getElementById('toolbar').style.display = 'flex';
        document.getElementById('activity-bar').style.display = 'flex';
        document.getElementById('canvas').style.pointerEvents = 'auto';
    }

    // Event listeners dla przycisków startowych
    startupNewProjectBtn.addEventListener('click', async () => {
        try {
            // Uruchom proces tworzenia nowego projektu
            await newMap();
            // Jeśli projekt został utworzony, ukryj modal
            if (currentProjectPath) {
                hideStartupModal();
            }
        } catch (error) {
            console.error('Błąd podczas tworzenia nowego projektu:', error);
            // Modal pozostaje widoczny w przypadku błędu
        }
    });

    startupOpenProjectBtn.addEventListener('click', async () => {
        try {
            // Uruchom proces otwierania projektu
            await loadProject();
            // Jeśli projekt został załadowany, ukryj modal
            if (currentProjectPath) {
                hideStartupModal();
            }
        } catch (error) {
            console.error('Błąd podczas otwierania projektu:', error);
            // Modal pozostaje widoczny w przypadku błędu
        }
    });

    // Event listener dla przycisku otwierania ostatniego projektu
    startupOpenLastProjectBtn.addEventListener('click', async () => {
        try {
            // Pobierz ścieżkę ostatniego projektu z configu przez IPC
            const config = await ipcRenderer.invoke('get-config');
            if (config && config.lastProject) {
                // Sprawdź, czy zapisana ścieżka wciąż istnieje przed próbą załadowania
                const exists = await ipcRenderer.invoke('directory-exists', config.lastProject);
                if (!exists) {
                    console.warn('Ostatni projekt nie istnieje:', config.lastProject);
                    if (window.showToast) {
                        window.showToast(`Nie znaleziono zapisanego projektu:\n${config.lastProject}`, 'error', 7000);
                    }
                    // Zapytaj użytkownika, czy chce wybrać inny projekt ręcznie
                    const choose = confirm('Nie znaleziono ostatniego projektu. Czy chcesz otworzyć inny projekt?');
                    if (choose) {
                        const opened = await loadProject();
                        if (opened && currentProjectPath) hideStartupModal();
                    }
                    return;
                }

                // Załaduj ostatni projekt
                const loaded = await loadProjectAtPath(config.lastProject);
                // Jeśli projekt został załadowany, ukryj modal
                if (loaded && currentProjectPath) {
                    hideStartupModal();
                }
            }
        } catch (error) {
            console.error('Błąd podczas otwierania ostatniego projektu:', error);
            // Modal pozostaje widoczny w przypadku błędu
        }
    });

    // Pokaż modal startowy przy załadowaniu aplikacji
    showStartupModal();
});