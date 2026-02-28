// Klasa zarządzająca stosem operacji undo/redo
window.UndoRedoManager = class UndoRedoManager {
    constructor() {
        this.undoStack = [];
        this.redoStack = [];
        this.maxStackSize = 100; // Maksymalna liczba operacji w historii
        this.batchCommands = []; // Przechowuje komendy w trakcie operacji wsadowej
        this.isBatchExecuting = false; // Flaga wskazująca czy jesteśmy w trakcie operacji wsadowej
    }

    // Dodajemy pomocniczą funkcję zwracającą listę ID nodów, na które wpływa komenda
    getAffectedNodeIds(command) {
        try {
            if (!command) return [];
            // Common properties used by commands
            if (command.targetId) return [command.targetId];
            if (command.nodeId) return [command.nodeId];
            if (command.nodeElement && command.nodeElement.id) return [command.nodeElement.id];
            if (command.nodeElements && Array.isArray(command.nodeElements)) {
                return command.nodeElements.map(ne => ne.id).filter(Boolean);
            }
            // Some commands store createdNodes (Paste/Clone) - ignore for local history
            return [];
        } catch (e) {
            console.warn('getAffectedNodeIds error', e);
            return [];
        }
    }

    // Rozpoczyna nową operację wsadową
    beginBatchOperation() {
        if (!this.isBatchExecuting) {
            this.batchCommands = [];
            this.isBatchExecuting = true;
        }
    }

    // Build a lightweight signature for a command to detect duplicates
    commandSignature(command) {
        try {
            if (!command) return '';
            const name = command.constructor && command.constructor.name ? command.constructor.name : 'Unknown';
            switch (name) {
                case 'MoveCustomElementCommand':
                case 'ResizeCustomElementCommand':
                    return `${name}:${command.nodeId}:${command.elementId}:${JSON.stringify(command.endPos||command.endRect||{})}`;
                case 'ChangeCustomElementPropsCommand':
                    // focus on the newProps since that's what matters for repeated user edits
                    return `${name}:${command.nodeId}:${command.elementId}:${JSON.stringify(command.newProps||{})}`;
                case 'AddCustomElementCommand':
                case 'DeleteCustomElementCommand':
                    return `${name}:${command.nodeId}:${command.elementId||command.addedElementId}`;
                default:
                    // Generic fallback: include constructor name and shallow serialisation
                    const shallow = {};
                    for (const k in command) {
                        if (!command.hasOwnProperty(k)) continue;
                        const v = command[k];
                        if (typeof v === 'function') continue;
                        if (['nodeData','nodeElement','createdNode','connection'].includes(k)) continue;
                        try { shallow[k] = v; } catch (e) { shallow[k] = String(v); }
                    }
                    return `${name}:${JSON.stringify(shallow)}`;
            }
        } catch (e) {
            console.warn('commandSignature error', e);
            return String(command.constructor && command.constructor.name) || '';
        }
    }

    // Check if command is duplicate of last command in given stack
    isDuplicateAgainstLast(command, stack) {
        try {
            if (!stack || stack.length === 0) return false;
            const last = stack[stack.length - 1];
            const sig1 = this.commandSignature(command);
            const sig2 = this.commandSignature(last);
            return sig1 && sig1 === sig2;
        } catch (e) {
            return false;
        }
    }

    // Kończy operację wsadową i zapisuje ją jako jedną operację w historii
    endBatchOperation() {
        if (this.isBatchExecuting && this.batchCommands.length > 0) {
            const batchCommand = new BatchCommand(this.batchCommands);
            this.undoStack.push(batchCommand);
            this.redoStack = []; // Czyścimy stos redo po nowej operacji
            this.isBatchExecuting = false;
            this.batchCommands = [];
        }
    }

    // Dodaje nową operację do stosu undo lub do aktualnej operacji wsadowej
    execute(command) {
        console.log('UndoRedoManager: Executing command', command.constructor.name);
        
        if (this.undoStack.length >= this.maxStackSize) {
            this.undoStack.shift(); // Usuń najstarszą operację, jeśli stos jest pełny
        }

        const result = command.execute();
        console.log('Command execution result:', result);

        // Jeśli komenda została wykonana pomyślnie, zdecyduj czy zapisujemy ją w lokalnej historii noda
        if (result) {
            const affected = this.getAffectedNodeIds(command);
            // Jeśli dokładnie jeden nod jest dotknięty i jest on w trybie layout-editing, użyj lokalnej historii
            if (affected.length === 1) {
                const nodeId = affected[0];
                const nodeData = window.nodes.find(n => n.id === nodeId);
                const nodeEl = nodeData ? nodeData.element : document.getElementById(nodeId);
                if (nodeEl && nodeEl.classList && nodeEl.classList.contains('layout-editing')) {
                    nodeData.localUndoStack = nodeData.localUndoStack || [];
                    nodeData.localRedoStack = nodeData.localRedoStack || [];
                    // limit size
                    if (nodeData.localUndoStack.length >= this.maxStackSize) nodeData.localUndoStack.shift();
                    if (this.isBatchExecuting) {
                        // Batch commands in local mode - push the command into batchCommands
                        // Avoid duplicate at end of batch (optional)
                        const lastBatch = this.batchCommands[this.batchCommands.length - 1];
                        if (!this.isDuplicateAgainstLast(command, this.batchCommands)) this.batchCommands.push(command);
                    } else {
                        // Deduplicate against the last local command to avoid recording identical consecutive ops
                        if (!this.isDuplicateAgainstLast(command, nodeData.localUndoStack)) {
                            nodeData.localUndoStack.push(command);
                            nodeData.localRedoStack = [];
                        } else {
                            console.debug('Duplicate local command skipped for node', nodeId, command.constructor.name);
                        }
                    }
                    console.log('Command recorded in local node history for', nodeId);
                    return;
                }
            }

            // Fallback: zapisz w globalnej historii
            if (this.isBatchExecuting) {
                console.log('Adding to batch commands');
                if (!this.isDuplicateAgainstLast(command, this.batchCommands)) this.batchCommands.push(command);
            } else {
                // Deduplicate against last global command to avoid noise from repeated identical ops
                if (!this.isDuplicateAgainstLast(command, this.undoStack)) {
                    console.log('Adding to undo stack');
                    this.undoStack.push(command);
                    this.redoStack = []; // Wyczyść stos redo po nowej operacji
                } else {
                    console.debug('Duplicate global command skipped', command.constructor.name);
                }
            }
        }
        
        console.log('Current undo stack size:', this.undoStack.length);
        
        console.log('Current undo stack size:', this.undoStack.length);
    }

    // Cofa ostatnią operację lub określoną liczbę operacji
    undo(steps = 1) {
        console.log('UndoRedoManager: Undo requested, steps:', steps);
        console.log('Current undo stack:', this.undoStack.map(cmd => cmd.constructor.name));
        
        let executedSteps = 0;
        while (executedSteps < steps && this.undoStack.length > 0) {
            const command = this.undoStack.pop();
            console.log('Undoing command:', command.constructor.name);
            
            const undoResult = command.undo();
            console.log('Undo result:', undoResult);
            
            if (undoResult) {
                this.redoStack.push(command);
                executedSteps++;
                console.log('Command undone successfully');
            } else {
                console.error('Command undo failed');
                // Put the command back on the undo stack if it failed
                this.undoStack.push(command);
                break;
            }
            
            // Jeśli cofnęliśmy operację wsadową, to liczy się ona jako jeden krok
            if (command instanceof BatchCommand) {
                console.log('Batch command found, stopping');
                executedSteps = steps; // Kończymy pętlę
            }
        }
        
        console.log('Undo completed, steps executed:', executedSteps);
        return executedSteps;
    }

    // Ponawia cofniętą operację lub określoną liczbę operacji
    redo(steps = 1) {
        let executedSteps = 0;
        while (executedSteps < steps && this.redoStack.length > 0) {
            const command = this.redoStack.pop();
            command.execute();
            this.undoStack.push(command);
            executedSteps++;
            // Jeśli ponowiliśmy operację wsadową, to liczy się ona jako jeden krok
            if (command instanceof BatchCommand) {
                executedSteps = steps; // Kończymy pętlę
            }
        }
        return executedSteps;
    }

    // Pobiera liczbę operacji możliwych do cofnięcia
    getUndoCount() {
        return this.undoStack.reduce((count, command) => {
            return count + (command instanceof BatchCommand ? 1 : 1);
        }, 0);
    }

    // Pobiera liczbę operacji możliwych do ponowienia
    getRedoCount() {
        return this.redoStack.reduce((count, command) => {
            return count + (command instanceof BatchCommand ? 1 : 1);
        }, 0);
    }

    // Czyści historię operacji
    clear() {
        this.undoStack = [];
        this.redoStack = [];
        this.batchCommands = [];
        this.isBatchExecuting = false;
    }

    // Sprawdza, czy można cofnąć operację
    canUndo() {
        return this.undoStack.length > 0;
    }

    // Sprawdza, czy można ponowić operację
    canRedo() {
        return this.redoStack.length > 0;
    }

    // Cofanie operacji dla konkretnego noda (lokalna historia)
    nodeUndo(nodeId, steps = 1) {
        const nodeData = window.nodes.find(n => n.id === nodeId);
        if (!nodeData || !nodeData.localUndoStack || nodeData.localUndoStack.length === 0) return 0;
        let executedSteps = 0;
        while (executedSteps < steps && nodeData.localUndoStack.length > 0) {
            const command = nodeData.localUndoStack.pop();
            try {
                const ok = command.undo();
                if (ok) {
                    nodeData.localRedoStack = nodeData.localRedoStack || [];
                    nodeData.localRedoStack.push(command);
                    executedSteps++;
                } else {
                    // push back if failed
                    nodeData.localUndoStack.push(command);
                    break;
                }
            } catch (e) {
                console.error('nodeUndo error', e);
                nodeData.localUndoStack.push(command);
                break;
            }
            if (command instanceof BatchCommand) { executedSteps = steps; }
        }
        return executedSteps;
    }

    // Ponowienie operacji dla konkretnego noda (lokalna historia)
    nodeRedo(nodeId, steps = 1) {
        const nodeData = window.nodes.find(n => n.id === nodeId);
        if (!nodeData || !nodeData.localRedoStack || nodeData.localRedoStack.length === 0) return 0;
        let executedSteps = 0;
        while (executedSteps < steps && nodeData.localRedoStack.length > 0) {
            const command = nodeData.localRedoStack.pop();
            try {
                const ok = command.execute();
                if (ok) {
                    nodeData.localUndoStack = nodeData.localUndoStack || [];
                    nodeData.localUndoStack.push(command);
                    executedSteps++;
                } else {
                    nodeData.localRedoStack.push(command);
                    break;
                }
            } catch (e) {
                console.error('nodeRedo error', e);
                nodeData.localRedoStack.push(command);
                break;
            }
            if (command instanceof BatchCommand) { executedSteps = steps; }
        }
        return executedSteps;
    }
};

// Globalne wygodne funkcje do wywoływania lokalnego undo/redo
window.nodeUndo = function(nodeId, steps = 1) {
    if (window.undoRedoManager) return window.undoRedoManager.nodeUndo(nodeId, steps);
    return 0;
};

window.nodeRedo = function(nodeId, steps = 1) {
    if (window.undoRedoManager) return window.undoRedoManager.nodeRedo(nodeId, steps);
    return 0;
};