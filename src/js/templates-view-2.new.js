let projectImages2 = [];
let otherProjectImages2 = [];
let filteredProjectImages2 = [];
let filteredOtherImages2 = [];

// Funkcja do wczytywania obrazków
async function loadImages2() {
    try {
        // Użyj istniejącej funkcji do pobrania obrazków
        const { currentProject, otherProjects } = getCachedImages();
        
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
    imagePreview.src = `project-asset://${image.path.replace(/\\/g, '/')}`;
    imagePreview.className = 'template-icon'; // wykorzystujemy istniejący styl ale dodamy własne modyfikacje
    imagePreview.style.width = '32px';
    imagePreview.style.height = '32px';
    imagePreview.style.objectFit = 'cover';
    imagePreview.style.borderRadius = '3px';
    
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
        e.dataTransfer.setData('text/x-mindmap-image-path', image.path);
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
    overlay.style.backgroundColor = 'rgba(0, 0, 0, 0.8)';
    overlay.style.display = 'flex';
    overlay.style.flexDirection = 'column';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';
    overlay.style.zIndex = '10000';

    const imageTitle = document.createElement('div');
    imageTitle.textContent = imageName;
    imageTitle.style.color = 'white';
    imageTitle.style.marginBottom = '20px';
    imageTitle.style.fontSize = '16px';

    const image = document.createElement('img');
    image.src = imageUrl;
    image.style.maxWidth = '90%';
    image.style.maxHeight = '80vh';
    image.style.objectFit = 'contain';
    image.style.border = '2px solid #444';
    image.style.borderRadius = '4px';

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
        header.addEventListener('click', () => {
            const section = header.closest('.templates-section');
            section.classList.toggle('collapsed');
            
            // Zapisz stan w localStorage
            const sectionId = section.querySelector('.templates-list').id;
            localStorage.setItem(`image-section-${sectionId}-collapsed`, section.classList.contains('collapsed'));
        });

        // Przywróć stan z localStorage
        const section = header.closest('.templates-section');
        const sectionId = section.querySelector('.templates-list').id;
        const isCollapsed = localStorage.getItem(`image-section-${sectionId}-collapsed`) === 'true';
        if (isCollapsed) {
            section.classList.add('collapsed');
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

// Wywołaj inicjalizację po załadowaniu dokumentu
document.addEventListener('DOMContentLoaded', initializeImagesView2);