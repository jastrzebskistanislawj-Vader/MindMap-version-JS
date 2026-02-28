/**
 * Global Clipboard System for MaindMap
 * Provides a centralized container for copying/pasting elements with type information
 */

class ClipboardSystem {
    constructor() {
        this.clipboard = {
            elements: [],           // Array to store multiple elements
            type: null,             // Type of elements stored (node, connection, etc.)
            timestamp: null,        // When the clipboard was last updated
            source: null            // Source of the copied elements (for tracking)
        };
        
        // Supported element types
        this.ELEMENT_TYPES = {
            NODE: 'node',
            CONNECTION: 'connection',
            CUSTOM_ELEMENT: 'customElement',
            STYLE: 'style',
            LAYOUT: 'layout',
            CONTENT: 'content',
            SIZE: 'size'
        };
        
        // Initialize the clipboard
        this.clear();
    }
    
    /**
     * Copy elements to clipboard
     * @param {Array|Object} elements - Element(s) to copy
     * @param {string} type - Type of elements being copied
     * @param {string} source - Optional source identifier
     */
    copy(elements, type, source = null) {
        // Convert single element to array
        const elementsArray = Array.isArray(elements) ? elements : [elements];
        
        // Debug output
        console.log('Clipboard copy called with:', elementsArray.length, 'elements of type:', type, elementsArray);
        
        // Validate element type - check if type is one of the supported values
        const supportedTypes = Object.values(this.ELEMENT_TYPES);
        if (!supportedTypes.includes(type)) {
            console.warn(`Unsupported clipboard element type: ${type}`);
            return false;
        }
        
        // Store elements in clipboard
        const deepClone = (obj) => {
            try {
                // Prefer structuredClone when available (preserves more types)
                if (typeof structuredClone === 'function') {
                    return structuredClone(obj);
                }
            } catch (e) {
                // Fallback below
            }
            // Fallback to JSON clone
            return JSON.parse(JSON.stringify(obj));
        };

        this.clipboard.elements = elementsArray.map(deepClone);
        this.clipboard.type = type;
        this.clipboard.timestamp = Date.now();
        this.clipboard.source = source;
        
        console.log(`Copied ${elementsArray.length} ${type}(s) to clipboard`);
        console.log('Clipboard contents:', this.clipboard.elements.length, this.clipboard.elements);
        return true;
    }
    
    /**
     * Paste elements from clipboard
     * @returns {Object|null} Clipboard contents or null if empty
     */
    paste() {
        if (this.isEmpty()) {
            console.log('Clipboard is empty, cannot paste');
            return null;
        }
        
        const result = {
            elements: this.clipboard.elements.map(el => JSON.parse(JSON.stringify(el))),
            type: this.clipboard.type,
            timestamp: this.clipboard.timestamp,
            source: this.clipboard.source
        };
        
        console.log('Clipboard paste result:', result.elements.length, 'elements of type:', result.type, result.elements);
        
        return result;
    }
    
    /**
     * Check if clipboard is empty
     * @returns {boolean} True if clipboard is empty
     */
    isEmpty() {
        const result = this.clipboard.elements.length === 0 || !this.clipboard.type;
        console.log('Clipboard isEmpty check:', result, 'elements length:', this.clipboard.elements.length, 'type:', this.clipboard.type);
        return result;
    }
    
    /**
     * Get clipboard contents without removing them
     * @returns {Object|null} Clipboard contents or null if empty
     */
    peek() {
        if (this.isEmpty()) {
            console.log('Clipboard is empty');
            return null;
        }
        
        const result = {
            elements: this.clipboard.elements,
            type: this.clipboard.type,
            count: this.clipboard.elements.length,
            timestamp: this.clipboard.timestamp,
            source: this.clipboard.source
        };
        
        console.log('Clipboard peek result:', result.count, 'elements of type:', result.type, result.elements);
        
        return result;
    }
    
    /**
     * Clear clipboard contents
     */
    clear() {
        this.clipboard.elements = [];
        this.clipboard.type = null;
        this.clipboard.timestamp = null;
        this.clipboard.source = null;
        
        console.log('Clipboard cleared');
    }
    
    /**
     * Get element type constants
     * @returns {Object} Element type constants
     */
    getTypes() {
        return this.ELEMENT_TYPES;
    }
    
    /**
     * Check if clipboard contains specific type of elements
     * @param {string} type - Element type to check
     * @returns {boolean} True if clipboard contains elements of specified type
     */
    hasType(type) {
        const result = this.clipboard.type === type && !this.isEmpty();
        console.log('Clipboard hasType check:', type, 'result:', result, 'current type:', this.clipboard.type, 'is empty:', this.isEmpty());
        return result;
    }
}

// Create global instance
const globalClipboard = new ClipboardSystem();

// Make it globally accessible
window.globalClipboard = globalClipboard;

// Convenience helpers for nodes
// Copy an array of node objects into the clipboard as NODE type
window.copyNodes = function(nodes, source = 'app') {
    return window.globalClipboard.copy(nodes, window.globalClipboard.getTypes().NODE, source);
};

// Peek nodes from clipboard; returns an array (empty if none)
window.peekNodes = function() {
    const data = window.globalClipboard.peek();
    if (data && data.type === window.globalClipboard.getTypes().NODE && Array.isArray(data.elements)) {
        return data.elements;
    }
    return [];
};

// Export for module systems (if needed)
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ClipboardSystem, globalClipboard };
}
