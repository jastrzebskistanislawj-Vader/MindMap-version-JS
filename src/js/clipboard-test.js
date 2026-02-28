/**
 * Test file for the Global Clipboard System
 * This file contains tests to verify the clipboard system is working correctly
 */

function runClipboardTests() {
    console.log('Running Clipboard System Tests...');
    
    // Test 1: Check if globalClipboard is available
    if (typeof window.globalClipboard === 'undefined') {
        console.error('FAIL: globalClipboard is not available');
        return;
    }
    console.log('PASS: globalClipboard is available');
    
    // Test 2: Check if element types are available
    const types = window.globalClipboard.getTypes();
    if (!types.NODE || !types.CONNECTION || !types.STYLE) {
        console.error('FAIL: Element types are not properly defined');
        return;
    }
    console.log('PASS: Element types are available');
    
    // Test 3: Test copying and pasting
    const testNode = {
        id: 'test-node-1',
        x: 100,
        y: 200,
        text: 'Test Node',
        styles: {
            width: 200,
            height: 100,
            backgroundColor: '#ffffff'
        }
    };
    
    // Copy the node
    window.globalClipboard.copy(testNode, types.NODE, 'test-source');
    
    // Check if clipboard has the right type
    if (!window.globalClipboard.hasType(types.NODE)) {
        console.error('FAIL: Clipboard does not have the correct type after copy');
        return;
    }
    console.log('PASS: Clipboard has correct type after copy');
    
    // Peek at clipboard contents
    const peekData = window.globalClipboard.peek();
    if (!peekData || peekData.count !== 1 || peekData.type !== types.NODE) {
        console.error('FAIL: Clipboard peek returned incorrect data');
        return;
    }
    console.log('PASS: Clipboard peek returned correct data');
    
    // Paste from clipboard
    const pasteData = window.globalClipboard.paste();
    if (!pasteData || pasteData.elements.length !== 1 || pasteData.type !== types.NODE) {
        console.error('FAIL: Clipboard paste returned incorrect data');
        return;
    }
    console.log('PASS: Clipboard paste returned correct data');
    
    // Test 4: Test clearing
    window.globalClipboard.clear();
    if (!window.globalClipboard.isEmpty()) {
        console.error('FAIL: Clipboard is not empty after clear');
        return;
    }
    console.log('PASS: Clipboard is empty after clear');
    
    // Test 5: Test copying multiple elements
    const testElements = [
        { type: 'text', content: 'Element 1' },
        { type: 'image', src: 'path/to/image.jpg' },
        { type: 'button', text: 'Click me' }
    ];
    
    window.globalClipboard.copy(testElements, types.CUSTOM_ELEMENT, 'multi-test');
    
    const multiPasteData = window.globalClipboard.paste();
    if (!multiPasteData || multiPasteData.elements.length !== 3) {
        console.error('FAIL: Multi-element copy/paste failed');
        return;
    }
    console.log('PASS: Multi-element copy/paste works correctly');
    
    // Final clear
    window.globalClipboard.clear();
    
    console.log('All Clipboard System Tests PASSED!');
}

// Run tests when the page loads
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runClipboardTests);
} else {
    runClipboardTests();
}

// Make test function available globally
window.runClipboardTests = runClipboardTests;
