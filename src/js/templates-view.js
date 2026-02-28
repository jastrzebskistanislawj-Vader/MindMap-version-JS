let projectTemplates = [];
let otherProjectTemplates = [];
let filteredProjectTemplates = [];
let filteredOtherTemplates = [];

// Funkcja do generowania unikalnej nazwy szablonu
async function generateUniqueTemplateName(baseName) {
    // Usuń .json z nazwy jeśli istnieje
    baseName = baseName.replace('.json', '');
    
    // Pobierz listę istniejących szablonów
    const templates = await ipcRenderer.invoke('get-project-templates');
    const existingNames = templates.map(t => t.fileName.replace('.json', ''));
    
    let newName = baseName;
    let counter = 1;
    
    // Dodawaj numerację, aż znajdziemy unikalną nazwę
    while (existingNames.includes(newName)) {
        newName = `${baseName} (${counter})`;
        counter++;
    }
    
    return newName;
}

// Funkcja do porównywania szablonów po wadze i nazwie
function getTemplateSignature(template) {
    const data = JSON.stringify(template.data);
    return {
        name: template.fileName,
        size: data.length
    };
}

// Funkcja sprawdzająca czy szablon o danej sygnaturze istnieje w projekcie
function isTemplateInProject(template, projectTemplates) {
    const templateSignature = getTemplateSignature(template);
    return projectTemplates.some(projectTemplate => {
        const projectSignature = getTemplateSignature(projectTemplate);
        return templateSignature.name === projectSignature.name && 
               templateSignature.size === projectSignature.size;
    });
}

// Funkcja sprawdzająca czy szablon o identycznej nazwie i zawartości istnieje w projekcie
function isTemplateExistsInProject(template, projectTemplates) {
    console.log('Sprawdzanie szablonu:', template.fileName);
    console.log('Liczba szablonów w projekcie:', projectTemplates.length);
    
    const templateContent = JSON.stringify(template.data);
    console.log('Zawartość sprawdzanego szablonu:', templateContent);
    
    const exists = projectTemplates.some(pt => {
        const ptContent = JSON.stringify(pt.data);
        const isEqual = templateContent === ptContent;
        console.log(`Porównanie z ${pt.fileName}:`, isEqual);
        return isEqual;
    });
    
    console.log('Czy szablon istnieje w projekcie:', exists);
    return exists;
}

// Funkcja do wczytywania szablonów
async function loadTemplates() {
    try {
        console.log('=== Rozpoczynam ładowanie szablonów ===');
        
        // 1. Załaduj szablony z aktualnego projektu (kategoria "W projekcie")
        console.log('Pobieranie szablonów z bieżącego projektu...');
        const templates = await ipcRenderer.invoke('get-project-templates');
        console.log('Pobrane szablony z projektu:', templates);
        
        projectTemplates = templates.map(template => {
            const mapped = {
                ...template,
                name: template.fileName.replace('.json', ''),
                date: new Date(template.modifiedTime).toLocaleDateString()
            };
            console.log('Przetworzony szablon projektu:', mapped);
            return mapped;
        });
        
        console.log('Wszystkie przetworzone szablony projektu:', projectTemplates);
        filteredProjectTemplates = [...projectTemplates];
        
        console.log('Załadowane szablony z projektu:', projectTemplates.length);

        // 2. Załaduj wszystkie szablony z innych projektów
        console.log('Pobieranie szablonów z innych projektów...');
        const allOtherTemplates = await ipcRenderer.invoke('get-all-project-templates');
        console.log('Pobrane wszystkie szablony z innych projektów:', allOtherTemplates);
        
        // 3. Filtruj szablony z innych projektów - pokazuj tylko te, których nie ma w projekcie
        console.log('=== Rozpoczynam filtrowanie szablonów z innych projektów ===');
        console.log('Liczba wszystkich szablonów z innych projektów:', allOtherTemplates.length);
        console.log('Liczba szablonów w bieżącym projekcie:', projectTemplates.length);
        
        // Dodajmy dokładniejsze sprawdzanie
        otherProjectTemplates = [];
        for (const template of allOtherTemplates) {
            console.log(`\nSprawdzam szablon: ${template.fileName} z projektu ${template.projectName}`);
            
            // Sprawdź czy jest dokładny duplikat w projekcie
            const isDuplicate = projectTemplates.some(pt => {
                const isSameContent = JSON.stringify(pt.data) === JSON.stringify(template.data);
                console.log(`Porównanie z ${pt.fileName}: ${isSameContent}`);
                return isSameContent;
            });
            
            if (!isDuplicate) {
                console.log('Szablon jest unikalny - dodaję do listy');
                otherProjectTemplates.push({
                    ...template,
                    name: template.fileName.replace('.json', ''),
                    date: new Date(template.modifiedTime).toLocaleDateString()
                });
            } else {
                console.log('Szablon jest duplikatem - pomijam');
            }
        }
        
        console.log('=== Wynik filtrowania ===');
        console.log('Liczba unikalnych szablonów z innych projektów:', otherProjectTemplates.length);
        
        console.log('Po filtrowaniu - szablony z innych projektów:', otherProjectTemplates.length);
        filteredOtherTemplates = [...otherProjectTemplates];
        
        console.log('Przefiltrowane szablony z innych projektów:', otherProjectTemplates.length);

        // Szablony już zostały przetworzone wcześniej, nie ma potrzeby ponownego przetwarzania
        filteredOtherTemplates = [...otherProjectTemplates];

        console.log('Załadowano szablony:', {
            wProjekcie: projectTemplates.length,
            zInnychProjektow: otherProjectTemplates.length
        });

        renderTemplatesList();
    } catch (error) {
        console.error('Błąd podczas ładowania szablonów:', error);
        showToast('Nie udało się załadować szablonów', 'error');
    }
}

// Funkcja do renderowania pojedynczego elementu szablonu
function createTemplateItem(template, isProjectTemplate = true) {
    const templateItem = document.createElement('div');
    templateItem.className = 'template-item';
    templateItem.draggable = true;
    templateItem.innerHTML = `
        <i class="template-icon fa-solid fa-clone"></i>
        <div class="template-info">
            <div class="template-name">${template.name}</div>
            <div class="template-date">
                ${isProjectTemplate ? template.date : `${template.projectName} - ${template.date}`}
            </div>
        </div>
        ${isProjectTemplate ? `
            <button class="template-delete" title="Usuń szablon">
                <i class="fa-solid fa-trash"></i>
            </button>
        ` : ''}
    `;

    // Obsługa przeciągania
    templateItem.addEventListener('dragstart', (e) => {
        if (e.target.closest('.template-delete')) {
            e.preventDefault();
            return;
        }
        e.dataTransfer.setData('application/json', JSON.stringify({
            data: template.data,
            path: template.path,
            name: template.name,
            projectName: template.projectName
        }));
        templateItem.classList.add('dragging');
    });

    templateItem.addEventListener('dragend', () => {
        templateItem.classList.remove('dragging');
    });

    // Obsługa usuwania szablonu (tylko dla szablonów z bieżącego projektu)
    if (isProjectTemplate) {
        const deleteButton = templateItem.querySelector('.template-delete');
        deleteButton.addEventListener('click', async (e) => {
            e.stopPropagation();
            
            // Przygotuj szczegóły szablonu do wyświetlenia
            const templateDetails = `Nazwa: ${template.name}\nData modyfikacji: ${template.date}`;
            const result = await showConfirmation('Czy na pewno chcesz usunąć ten szablon?', templateDetails);
            if (!result) return;

            try {
                const success = await ipcRenderer.invoke('delete-template', path.join(currentProjectPath, 'templates', `${template.name}.json`));
                if (success) {
                    showToast('Szablon został usunięty', 'success');
                    await loadTemplates(); // Odśwież listę
                }
            } catch (error) {
                console.error('Błąd podczas usuwania szablonu:', error);
                showToast('Nie udało się usunąć szablonu', 'error');
            }
        });
    }

    return templateItem;
}

// Funkcja do renderowania list szablonów
function renderTemplatesList() {
    // Renderuj szablony z bieżącego projektu
    const projectTemplatesList = document.getElementById('project-templates-list');
    const projectSection = projectTemplatesList.closest('.templates-section');
    const projectCount = projectSection.querySelector('.template-count');
    projectTemplatesList.innerHTML = '';
    filteredProjectTemplates.forEach(template => {
        projectTemplatesList.appendChild(createTemplateItem(template, true));
    });
    projectCount.textContent = filteredProjectTemplates.length;

    // Renderuj szablony z innych projektów
    const otherTemplatesList = document.getElementById('other-templates-list');
    const otherSection = otherTemplatesList.closest('.templates-section');
    const otherCount = otherSection.querySelector('.template-count');
    otherTemplatesList.innerHTML = '';
    filteredOtherTemplates.forEach(template => {
        otherTemplatesList.appendChild(createTemplateItem(template, false));
    });
    otherCount.textContent = filteredOtherTemplates.length;
}

// Funkcja inicjalizująca obsługę zwijania/rozwijania sekcji
function initializeTemplatesSections() {
    document.querySelectorAll('.section-header').forEach(header => {
        header.addEventListener('click', () => {
            const section = header.closest('.templates-section');
            section.classList.toggle('collapsed');
            
            // Zapisz stan w localStorage
            const sectionId = section.querySelector('.templates-list').id;
            localStorage.setItem(`template-section-${sectionId}-collapsed`, section.classList.contains('collapsed'));
        });

        // Przywróć stan z localStorage
        const section = header.closest('.templates-section');
        const sectionId = section.querySelector('.templates-list').id;
        const isCollapsed = localStorage.getItem(`template-section-${sectionId}-collapsed`) === 'true';
        if (isCollapsed) {
            section.classList.add('collapsed');
        }
    });
}

// Nasłuchiwanie na zdarzenie zapisania szablonu
ipcRenderer.on('template-saved', async () => {
    console.log('Otrzymano zdarzenie template-saved, odświeżam listę szablonów');
    await loadTemplates();
});

// Funkcja do filtrowania szablonów
function filterTemplates(searchText) {
    const text = searchText.toLowerCase();
    filteredProjectTemplates = projectTemplates.filter(template => 
        template.name.toLowerCase().includes(text)
    );
    filteredOtherTemplates = otherProjectTemplates.filter(template => 
        template.name.toLowerCase().includes(text) ||
        template.projectName.toLowerCase().includes(text)
    );
    renderTemplatesList();
}

// Inicjalizacja widoku szablonów
function initializeTemplatesView() {
    const searchInput = document.getElementById('templates-search-input');
    const templatesBtn = document.getElementById('templates-btn');
    
    // Inicjalizacja sekcji zwijanych
    initializeTemplatesSections();
    
    // Nasłuchuj zmian w polu wyszukiwania
    searchInput.addEventListener('input', (e) => {
        filterTemplates(e.target.value);
    });

    // Ładuj szablony gdy widok jest aktywowany
    templatesBtn.addEventListener('click', () => {
        const templatesView = document.getElementById('templates-view');
        if (templatesView.classList.contains('active')) {
            loadTemplates();
        }
    });

    // Załaduj szablony również gdy panel jest już aktywny
    if (document.getElementById('templates-view').classList.contains('active')) {
        loadTemplates();
    }

    // Obsługa upuszczania szablonu na listę szablonów projektu
    const projectTemplatesList = document.getElementById('project-templates-list');
    projectTemplatesList.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
    });

    projectTemplatesList.addEventListener('drop', async (e) => {
        e.preventDefault();
        const templateData = e.dataTransfer.getData('application/json');
        if (templateData) {
            try {
                const template = JSON.parse(templateData);
                // Sprawdź czy szablon jest z kategorii "inne"
                const isFromOtherProjects = otherProjectTemplates.some(t => 
                    t.path === template.path
                );

                if (isFromOtherProjects) {
                    // Kopiuj szablon do aktualnego projektu
                    const newTemplateName = await generateUniqueTemplateName(template.name);
                    const newTemplatePath = path.join(currentProjectPath, 'templates', `${newTemplateName}.json`);
                    
                    try {
                        // Zapisz szablon w folderze aktualnego projektu
                        const storePath = await ipcRenderer.invoke('get-store-path');
                        const sourceProjectPath = template.projectName ? path.join(storePath, template.projectName) : null;
                        await ipcRenderer.invoke('save-template', {
                            templatePath: newTemplatePath,
                            data: template.data,
                            sourceProjectPath: sourceProjectPath
                        });

                        // Aktualizuj widok szablonów
                        await loadTemplates();

                        if (window.showToast) {
                            window.showToast('Szablon został skopiowany do projektu', 'success');
                        }
                    } catch (error) {
                        console.error('Błąd podczas kopiowania szablonu:', error);
                        if (window.showToast) {
                            window.showToast('Błąd podczas kopiowania szablonu', 'error');
                        }
                    }
                }
            } catch (error) {
                console.error('Błąd podczas przetwarzania przeciągniętego szablonu:', error);
                if (window.showToast) {
                    window.showToast('Błąd podczas przetwarzania szablonu', 'error');
                }
            }
        }
    });

    // Dodaj obsługę upuszczania szablonu na canvas
    const canvas = document.getElementById('canvas');
    canvas.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
    });

    // Obsługa upuszczenia szablonu na canvas
    canvas.addEventListener('drop', async (e) => {
        e.preventDefault();
        const templateData = e.dataTransfer.getData('application/json');
        if (!templateData) return;

        try {
            console.log('Otrzymano dane szablonu:', templateData);
            const template = JSON.parse(templateData);
            console.log('Sparsowany szablon:', template);
            
            // Oblicz pozycję upuszczenia w koordynatach świata
            const worldCoords = window.screenToWorld(e.clientX, e.clientY);

            // Najpierw sprawdźmy stan szablonów w projekcie
            console.log('=== Stan przed dodaniem szablonu ===');
            console.log('Szablony w projekcie:', projectTemplates);
            console.log('Szablony z innych projektów:', otherProjectTemplates);

            // 1. Sprawdź źródło szablonu
            const isFromOtherProject = otherProjectTemplates.some(t => {
                // Porównaj nazwę bez rozszerzenia .json
                const templateName = template.name || template.fileName?.replace('.json', '');
                const otherTemplateName = t.fileName.replace('.json', '');
                
                const isSame = otherTemplateName === templateName && 
                             t.projectName === template.projectName;
                
                console.log(`Porównanie z szablonem z innych projektów:`, {
                    templateName,
                    otherTemplateName,
                    tProjectName: t.projectName,
                    templateProjectName: template.projectName,
                    isSame
                });
                return isSame;
            });

            console.log('Czy szablon jest z innych projektów:', isFromOtherProject);

            if (!isFromOtherProject) {
                // ZMIANA: Jeśli szablon nie jest rozpoznany jako szablon z innych projektów,
                // prawdopodobnie coś poszło nie tak - kontynuujmy proces dodawania
                console.log('Szablon nie został rozpoznany jako szablon z innych projektów - kontynuujemy proces dodawania');
            }

            // 2. Sprawdź czy identyczny szablon już istnieje w projekcie
            console.log('=== Sprawdzanie duplikatów ===');
            console.log('Sprawdzany szablon:', {
                nazwa: template.fileName,
                dane: template.data
            });
            
            const existingTemplate = projectTemplates.find(t => {
                console.log('Porównanie z:', t.fileName);
                const existingData = JSON.stringify(t.data);
                const newData = JSON.stringify(template.data);
                const isEqual = existingData === newData;
                console.log('Wynik porównania:', isEqual);
                console.log('Zawartość istniejącego:', existingData);
                console.log('Zawartość nowego:', newData);
                return isEqual;
            });

            if (existingTemplate) {
                console.log('Znaleziono identyczny szablon:', existingTemplate.fileName);
            if (window.CreateNodeCommand && window.undoRedoManager) {
                const cmd = new window.CreateNodeCommand(worldCoords.x, worldCoords.y, existingTemplate.data);
                window.undoRedoManager.execute(cmd);
                try {
                    if (cmd.createdNode && cmd.createdNode.id) {
                        clearSelection();
                        const el = document.getElementById(cmd.createdNode.id);
                        if (el) selectNode(el);
                    }
                } catch (e) { /* ignore selection errors */ }
            } else {
                window.createNode(worldCoords.x, worldCoords.y, existingTemplate.data);
            }
            return;
        }

        console.log('=== Dodawanie nowego szablonu ===');

        // 3. Jeśli szablon nie istnieje w projekcie, dodaj go
        console.log('Generowanie nowej nazwy dla szablonu...');
        const templateName = template.name || template.fileName?.replace('.json', '') || 'nowy_szablon';
        console.log('Nazwa szablonu do zapisania:', templateName);            const newTemplateName = await generateUniqueTemplateName(templateName);
            console.log('Wygenerowana unikalna nazwa:', newTemplateName);
            
            const newTemplatePath = path.join(currentProjectPath, 'templates', `${newTemplateName}.json`);
            console.log('Ścieżka dla nowego szablonu:', newTemplatePath);
            
            try {
                console.log('Zapisywanie nowego szablonu...');
                // Zapisz nowy szablon w projekcie
                const storePath = await ipcRenderer.invoke('get-store-path');
                const sourceProjectPath = template.projectName ? path.join(storePath, template.projectName) : null;
                const saveResult = await ipcRenderer.invoke('save-template', {
                    templatePath: newTemplatePath,
                    data: template.data,
                    sourceProjectPath: sourceProjectPath
                });
                console.log('Wynik zapisu:', saveResult);

                console.log('Czekam na aktualizację systemu plików...');
                // Poczekaj na aktualizację systemu plików
                await new Promise(resolve => setTimeout(resolve, 500)); // Zwiększamy czas oczekiwania

                console.log('Odświeżanie listy szablonów...');
                // Odśwież widok szablonów
                await loadTemplates();
                
                console.log('Tworzenie nowego węzła...');
                // Utwórz węzeł z nowego szablonu
                if (window.CreateNodeCommand && window.undoRedoManager) {
                    const cmd = new window.CreateNodeCommand(worldCoords.x, worldCoords.y, template.data);
                    window.undoRedoManager.execute(cmd);
                    try {
                        if (cmd.createdNode && cmd.createdNode.id) {
                            clearSelection();
                            const el = document.getElementById(cmd.createdNode.id);
                            if (el) selectNode(el);
                        }
                    } catch (e) { /* ignore selection errors */ }
                } else {
                    window.createNode(worldCoords.x, worldCoords.y, template.data);
                }

                if (window.showToast) {
                    window.showToast('Szablon został dodany do projektu', 'success');
                }
            } catch (error) {
                console.error('Błąd podczas dodawania szablonu:', error);
                if (window.showToast) {
                    window.showToast('Błąd podczas dodawania szablonu', 'error');
                }
            }
        } catch (error) {
            console.error('Błąd podczas tworzenia węzła z szablonu:', error);
            showToast('Nie udało się utworzyć węzła z szablonu', 'error');
        }
    });
}

// Wywołaj inicjalizację po załadowaniu dokumentu
document.addEventListener('DOMContentLoaded', initializeTemplatesView);