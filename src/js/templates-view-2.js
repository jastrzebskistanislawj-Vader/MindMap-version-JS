let projectImages2 = [];
let otherProjectImages2 = [];
let filteredProjectImages2 = [];
let filteredOtherImages2 = [];

// Funkcja do wczytywania obrazków
async function loadImages2() {
    try {
        await window.preloadImageList?.(); // Odśwież cache obrazków
        // Użyj istniejącej funkcji do pobrania obrazków
        const { currentProject, otherProjects } = window.getCachedImages ? window.getCachedImages() : { currentProject: [], otherProjects: [] };
        
        // Załaduj obrazki z aktualnego projektu
        projectImages2 = currentProject.map(imagePath => ({
            path: imagePath,
            name: imagePath.split(/[\\/]/).pop(),
            date: new Date().toLocaleDateString() // możemy dodać później rzeczywistą datę
        }));
        filteredProjectImages2 = [...projectImages2];

        // Załaduj obrazki z innych projektów
        otherProjectImages2 = otherProjects.map(imagePath => ({
            path: imagePath,
            name: imagePath.split(/[\\/]/).pop(),
            projectName: imagePath.split(/[\\/]/).slice(-3, -2)[0] // nazwa folderu projektu
        }));
        filteredOtherImages2 = [...otherProjectImages2];

        renderImagesList2();
    } catch (error) {
        console.error('Błąd podczas ładowania obrazków:', error);
        showToast('Nie udało się załadować obrazków', 'error');
    }
}

// Funkcja do renderowania pojedynczego elementu obrazka
function createImageItem2(image, isProjectImage = true) {
    const imageItem = document.createElement('div');
    imageItem.className = 'template-item'; // zachowujemy klasy z szablonów dla spójnego wyglądu
    imageItem.draggable = true;
    
    const imagePreview = document.createElement('img');
    imagePreview.src = `project-asset://${image.path}`;
    imagePreview.className = 'template-icon'; // wykorzystujemy istniejący styl ale dodamy własne modyfikacje
    imagePreview.style.width = '48px';
    imagePreview.style.height = '48px';
    imagePreview.style.objectFit = 'cover';
    imagePreview.style.borderRadius = '4px';
    imagePreview.style.border = '1px solid #ccc';
    
    const infoDiv = document.createElement('div');
    infoDiv.className = 'template-info';
    
    const nameDiv = document.createElement('div');
    nameDiv.className = 'template-name';
    nameDiv.textContent = image.name;
    
    const dateDiv = document.createElement('div');
    dateDiv.className = 'template-date';
    dateDiv.textContent = isProjectImage ? 'W tym projekcie' : `Projekt: ${image.projectName}`;
    
    infoDiv.appendChild(nameDiv);
    infoDiv.appendChild(dateDiv);
    
    imageItem.appendChild(imagePreview);
    imageItem.appendChild(infoDiv);

    // Obsługa przeciągania
    imageItem.addEventListener('dragstart', (e) => {
        // Dodaj informację czy obrazek jest z bieżącego projektu czy z innych
        e.dataTransfer.setData('text/x-mindmap-image-path', image.path);
        e.dataTransfer.setData('text/x-mindmap-image-source', isProjectImage ? 'current' : 'other');
        e.dataTransfer.setData('text/x-mindmap-image-project', isProjectImage ? 'current' : image.projectName);
        imageItem.classList.add('dragging');
    });

    imageItem.addEventListener('dragend', () => {
        imageItem.classList.remove('dragging');
    });

    // Dodaj podgląd po kliknięciu
    imageItem.addEventListener('click', () => {
        const imageUrl = `project-asset://${image.path.replace(/\\/g, '/')}`;
        showImagePreview(imageUrl, image.name);
    });

    return imageItem;
}

// Funkcja do wyświetlania podglądu obrazka
function showImagePreview(imageUrl, imageName) {
    const overlay = document.createElement('div');
    overlay.className = 'image-preview-overlay';
    overlay.style.position = 'fixed';
    overlay.style.top = '0';
    overlay.style.left = '0';
    overlay.style.width = '100%';
    overlay.style.height = '100%';
    overlay.style.backgroundColor = 'rgba(0, 0, 0, 0.85)';
    overlay.style.display = 'flex';
    overlay.style.flexDirection = 'column';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';
    overlay.style.zIndex = '10000';
    overlay.style.backdropFilter = 'blur(5px)';

    const imageTitle = document.createElement('div');
    imageTitle.textContent = imageName;
    imageTitle.style.color = 'white';
    imageTitle.style.marginBottom = '20px';
    imageTitle.style.fontSize = '16px';
    imageTitle.style.textShadow = '0 1px 2px rgba(0,0,0,0.5)';

    const image = document.createElement('img');
    image.src = imageUrl;
    image.style.maxWidth = '90%';
    image.style.maxHeight = '80vh';
    image.style.objectFit = 'contain';
    image.style.border = '2px solid rgba(255,255,255,0.2)';
    image.style.borderRadius = '8px';
    image.style.boxShadow = '0 4px 12px rgba(0,0,0,0.3)';

    overlay.appendChild(imageTitle);
    overlay.appendChild(image);

    overlay.addEventListener('click', () => {
        overlay.remove();
    });

    document.body.appendChild(overlay);
}

// Funkcja do renderowania list obrazków
function renderImagesList2() {
    // Renderuj obrazki z bieżącego projektu
    const projectImagesList = document.getElementById('project-templates-list-2');
    const projectSection = projectImagesList.closest('.templates-section');
    const projectCount = projectSection.querySelector('.template-count');
    projectImagesList.innerHTML = '';
    filteredProjectImages2.forEach(image => {
        projectImagesList.appendChild(createImageItem2(image, true));
    });
    projectCount.textContent = filteredProjectImages2.length;

    // Renderuj obrazki z innych projektów
    const otherImagesList = document.getElementById('other-templates-list-2');
    const otherSection = otherImagesList.closest('.templates-section');
    const otherCount = otherSection.querySelector('.template-count');
    otherImagesList.innerHTML = '';
    filteredOtherImages2.forEach(image => {
        otherImagesList.appendChild(createImageItem2(image, false));
    });
    otherCount.textContent = filteredOtherImages2.length;
}

// Funkcja inicjalizująca obsługę zwijania/rozwijania sekcji
function initializeImageSections2() {
    document.querySelectorAll('#templates-view-2 .section-header').forEach(header => {
        // Usuń poprzednie listenery, jeśli istnieją
        const newHeader = header.cloneNode(true);
        header.parentNode.replaceChild(newHeader, header);
        
        newHeader.addEventListener('click', (e) => {
            // Zatrzymaj propagację, aby uniknąć konfliktu z innymi listenerami
            e.stopPropagation();
            
            const section = newHeader.closest('.templates-section');
            const list = section.querySelector('.templates-list');
            const icon = newHeader.querySelector('.section-toggle');
            
            // Toggle collapsed state
            if (section.classList.contains('collapsed')) {
                section.classList.remove('collapsed');
                list.style.display = 'block';
                icon.style.transform = 'rotate(0deg)';
            } else {
                section.classList.add('collapsed');
                list.style.display = 'none';
                icon.style.transform = 'rotate(-90deg)';
            }
            
            // Zapisz stan w localStorage
            const sectionId = list.id;
            localStorage.setItem(`image-section-${sectionId}-collapsed`, section.classList.contains('collapsed'));
        });

        // Przywróć stan z localStorage
        const section = newHeader.closest('.templates-section');
        const list = section.querySelector('.templates-list');
        const icon = newHeader.querySelector('.section-toggle');
        const sectionId = list.id;
        const isCollapsed = localStorage.getItem(`image-section-${sectionId}-collapsed`) === 'true';
        
        if (isCollapsed) {
            section.classList.add('collapsed');
            list.style.display = 'none';
            icon.style.transform = 'rotate(-90deg)';
        } else {
            section.classList.remove('collapsed');
            list.style.display = 'block';
            icon.style.transform = 'rotate(0deg)';
        }
    });
}

// Funkcja do filtrowania obrazków
function filterImages2(searchText) {
    const text = searchText.toLowerCase();
    
    // Filtruj obrazki z bieżącego projektu
    filteredProjectImages2 = projectImages2.filter(image => 
        image.name.toLowerCase().includes(text)
    );
    
    // Filtruj obrazki z innych projektów
    filteredOtherImages2 = otherProjectImages2.filter(image => 
        image.name.toLowerCase().includes(text) ||
        image.projectName.toLowerCase().includes(text)
    );
    
    renderImagesList2();
}

// Inicjalizacja widoku obrazków
function initializeImagesView2() {
    const searchInput = document.getElementById('templates-search-input-2');
    const imagesBtn2 = document.getElementById('templates-btn-2');
    
    // Inicjalizacja sekcji zwijanych
    initializeImageSections2();
    
    // Nasłuchuj zmian w polu wyszukiwania
    searchInput.addEventListener('input', (e) => {
        filterImages2(e.target.value);
    });

    // Ładuj obrazki gdy widok jest aktywowany
    imagesBtn2.addEventListener('click', () => {
        const imagesView2 = document.getElementById('templates-view-2');
        if (imagesView2.classList.contains('active')) {
            loadImages2();
        }
    });
}

// Funkcja odświeżania widoku obrazków
async function refreshImageView2() {
    if (document.getElementById('templates-view-2').classList.contains('active')) {
        await window.preloadImageList?.();
        loadImages2();
    }
}

// Eksportuj funkcję odświeżania globalnie
window.refreshImageView2 = refreshImageView2;

// Wywołaj inicjalizację po załadowaniu dokumentu
document.addEventListener('DOMContentLoaded', async () => {
    await window.preloadImageList?.(); // Załaduj cache obrazków jeśli funkcja jest dostępna
    initializeImagesView2();
    loadImages2(); // Załaduj obrazki do widoku
});