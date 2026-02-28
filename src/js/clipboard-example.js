/**
 * Example usage of the Global Clipboard System
 * This file demonstrates how to use the new clipboard system in MaindMap
 */

// Example 1: Copying a node
function copyNodeExample(nodeData) {
    // Copy a single node to clipboard
    window.globalClipboard.copy(nodeData, window.globalClipboard.getTypes().NODE, 'node-copy-example');
    
    // Check what's in clipboard
    const clipboardContents = window.globalClipboard.peek();
    console.log('Clipboard contents:', clipboardContents);
    
    // Check if clipboard has a specific type
    if (window.globalClipboard.hasType(window.globalClipboard.getTypes().NODE)) {
        console.log('Clipboard contains a node');
    }
}

// Example 2: Copying multiple elements
function copyMultipleElementsExample(elements) {
    // Copy multiple elements to clipboard
    window.globalClipboard.copy(elements, window.globalClipboard.getTypes().CUSTOM_ELEMENT, 'multi-element-copy');
    
    console.log(`Copied ${elements.length} elements to clipboard`);
}

// Example 3: Pasting from clipboard
function pasteFromClipboardExample() {
    // Get clipboard contents
    const clipboardData = window.globalClipboard.paste();
    
    if (clipboardData) {
        console.log(`Pasted ${clipboardData.elements.length} ${clipboardData.type}(s)`);
        
        // Process each element
        clipboardData.elements.forEach((element, index) => {
            console.log(`Element ${index}:`, element);
            // Create new element based on clipboard data
            // createNewElement(element, clipboardData.type);
        });
        
        return clipboardData.elements;
    } else {
        console.log('Clipboard is empty');
        return [];
    }
}

// Example 4: Using the adapter to sync with existing system
function syncClipboardExample() {
    // If you've modified the old clipboard variables and want to sync to the new system
    if (typeof window.ClipboardAdapter !== 'undefined') {
        window.ClipboardAdapter.updateFromExistingVariables();
    }
    
    // If you want to update the old variables from the new system
    if (typeof window.ClipboardAdapter !== 'undefined') {
        window.ClipboardAdapter.syncWithExistingVariables();
    }
}

// Example 5: Clearing the clipboard
function clearClipboardExample() {
    window.globalClipboard.clear();
    console.log('Clipboard cleared');
}

// Make examples available globally for testing
window.clipboardExamples = {
    copyNode: copyNodeExample,
    copyMultiple: copyMultipleElementsExample,
    paste: pasteFromClipboardExample,
    sync: syncClipboardExample,
    clear: clearClipboardExample
};

// Export for module systems (if needed)
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        copyNodeExample,
        copyMultipleElementsExample,
        pasteFromClipboardExample,
        syncClipboardExample,
        clearClipboardExample
    };
}
