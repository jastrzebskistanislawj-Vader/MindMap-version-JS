const { dialog, net } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROJECT_FILE_NAME = 'data.json';
let storePath;

function initialize(app, projectRootPath) {
    storePath = path.join(projectRootPath, 'store');
    // Upewnij się, że folder 'store' istnieje przy starcie aplikacji.
    if (!fs.existsSync(storePath)) {
        fs.mkdirSync(storePath, { recursive: true });
    }
    
    // Utwórz config.json w głównym folderze store jeśli nie istnieje
    const configFilePath = path.join(storePath, 'config.json');
    if (!fs.existsSync(configFilePath)) {
        const defaultConfig = {
            appName: 'MaindMap',
            version: '1.0.0',
            createdAt: new Date().toISOString(),
            lastModified: new Date().toISOString(),
            settings: {
                theme: 'light',
                language: 'pl',
                autoSave: true
            }
        };
        fs.writeFileSync(configFilePath, JSON.stringify(defaultConfig, null, 2), 'utf-8');
        console.log('Utworzono plik konfiguracyjny config.json w folderze store');
    } else {
        console.log('Plik konfiguracyjny config.json już istnieje w folderze store');
    }
}

/**
 * Tworzy zupełnie nowy, pusty projekt bez kopiowania jakichkolwiek danych
 * z aktualnie otwartego projektu.
 * Struktura: store/Nowy projekt/data.json + store/Nowy projekt/images/
 * @param {import('electron').BrowserWindow} browserWindow - Instancja okna.
 * @returns {string | null} - Ścieżka do utworzonego projektu lub null, jeśli anulowano/błąd.
 */
function createEmptyProject(browserWindow) {
  // 1. Wygeneruj unikalną nazwę projektu
  let suggestedName = 'Nowy projekt';
  let counter = 1;

  while (fs.existsSync(path.join(storePath, suggestedName))) {
    suggestedName = `Nowy projekt (${counter++})`;
  }

  // 2. Wybierz lokalizację/nazwę w folderze store
  const selectedPath = dialog.showSaveDialogSync(browserWindow, {
    title: 'Utwórz nowy projekt - podaj nazwę projektu',
    defaultPath: path.join(storePath, suggestedName),
    properties: ['createDirectory'],
    buttonLabel: 'Utwórz Projekt'
  });

  if (!selectedPath) {
    return null; // użytkownik anulował
  }

  const projectPath = selectedPath;
  const projectName = path.basename(projectPath);
  const parentDir = path.dirname(projectPath);
  const finalProjectPath = path.resolve(parentDir) === path.resolve(storePath)
    ? projectPath
    : path.join(storePath, projectName);

  try {
    // 3. Utwórz folder projektu i podfoldery images oraz templates
    fs.mkdirSync(finalProjectPath, { recursive: true });
    const imagesPath = path.join(finalProjectPath, 'images');
    const templatesPath = path.join(finalProjectPath, 'templates');
    fs.mkdirSync(imagesPath, { recursive: true });
    fs.mkdirSync(templatesPath, { recursive: true });

    // 4. Zapisz domyślne, puste dane projektu
    const defaultData = {
      nodes: [],
      connections: [],
      view: { panX: 0, panY: 0, scale: 1 }
    };
    const dataFilePath = path.join(finalProjectPath, PROJECT_FILE_NAME);
    fs.writeFileSync(dataFilePath, JSON.stringify(defaultData, null, 2), 'utf-8');

    console.log(`Utworzono pusty projekt: ${finalProjectPath}`);
    return finalProjectPath;
  } catch (error) {
    console.error('Błąd podczas tworzenia pustego projektu:', error);
    dialog.showErrorBox('Błąd tworzenia projektu', 'Nie udało się utworzyć nowego projektu.');
    return null;
  }
}

/**
 * Otwiera systemowe okno dialogowe zapisu pliku i zapisuje dane.
 * @param {import('electron').BrowserWindow} browserWindow - Instancja okna.
 * @param {string} projectPath - Ścieżka do folderu projektu.
 * @param {string} data - Dane do zapisania w pliku (w formacie JSON).
 * @returns {boolean} - Czy zapis się powiódł.
 */
function saveProject(projectPath, data) {
    if (!projectPath) return false;
    try {
        const filePath = path.join(projectPath, PROJECT_FILE_NAME);
        fs.writeFileSync(filePath, data, 'utf-8');
        return true;
    } catch (error) {
        console.error('Błąd podczas zapisu projektu:', error);
        dialog.showErrorBox('Błąd zapisu', 'Nie udało się zapisać projektu.');
        return false;
    }
}

/**
 * Tworzy nowy projekt - generuje unikalną nazwę w folderze store i pozwala użytkownikowi ją zmienić.
 * Struktura: store/NazwaProjektu/data.json + store/NazwaProjektu/images/
 * @param {import('electron').BrowserWindow} browserWindow - Instancja okna.
 * @param {string} data - Dane do zapisania.
 * @returns {string | null} - Ścieżka do folderu zapisanego projektu lub null.
 */
function saveAsNewProject(browserWindow, data) {
  // 1. Wygeneruj unikalną nazwę projektu
  let suggestedName = 'Nowy projekt';
  let counter = 1;
  
  // Sprawdź czy nazwa już istnieje i znajdź unikalną
  while (fs.existsSync(path.join(storePath, suggestedName))) {
    suggestedName = `Nowy projekt (${counter++})`;
  }

  // 2. Pokaż dialog z sugerowaną nazwą w folderze store
  const selectedPath = dialog.showSaveDialogSync(browserWindow, {
    title: 'Utwórz nowy projekt - podaj nazwę projektu',
    defaultPath: path.join(storePath, suggestedName),
    properties: ['createDirectory'],
    buttonLabel: 'Utwórz Projekt'
  });

  if (!selectedPath) {
    return null; // Użytkownik anulował
  }

  // 3. Sprawdź czy ścieżka jest w folderze store
  const projectPath = selectedPath;
  const projectName = path.basename(projectPath);
  const parentDir = path.dirname(projectPath);
  
  // Jeśli użytkownik wybrał ścieżkę poza store, przesuń do store
  const finalProjectPath = path.resolve(parentDir) === path.resolve(storePath) 
    ? projectPath 
    : path.join(storePath, projectName);

  try {
    // 4. Utwórz folder projektu
    fs.mkdirSync(finalProjectPath, { recursive: true });

    // 5. Utwórz foldery images i templates
    const imagesPath = path.join(finalProjectPath, 'images');
    const templatesPath = path.join(finalProjectPath, 'templates');
    fs.mkdirSync(imagesPath, { recursive: true });
    fs.mkdirSync(templatesPath, { recursive: true });

    // 7. Zapisz plik data.json
    const dataFilePath = path.join(finalProjectPath, PROJECT_FILE_NAME);
    fs.writeFileSync(dataFilePath, data, 'utf-8');

    console.log(`Utworzono nowy projekt: ${finalProjectPath}`);
    return finalProjectPath;

  } catch (error) {
    console.error('Błąd podczas tworzenia projektu:', error);
    dialog.showErrorBox('Błąd', `Nie udało się utworzyć projektu: ${error.message}`);
    
    // Spróbuj wyczyścić w przypadku błędu
    try {
      if (fs.existsSync(finalProjectPath)) {
        fs.rmSync(finalProjectPath, { recursive: true, force: true });
      }
    } catch (cleanupError) {
      console.error('Błąd podczas czyszczenia:', cleanupError);
    }
    
    return null;
  }
}

/**
 * Otwiera systemowe okno dialogowe otwierania folderu projektu i odczytuje jego zawartość.
 * @param {import('electron').BrowserWindow} browserWindow - Instancja okna.
 * @returns {{projectPath: string, content: string} | null} - Obiekt ze ścieżką i zawartością pliku lub null.
 */
function openProject(browserWindow) {
  const result = dialog.showOpenDialogSync(browserWindow, {
    title: 'Otwórz projekt mapy myśli',
    defaultPath: storePath,
    properties: ['openDirectory']
  });

  if (result && result.length > 0) {
    const projectPath = result[0];
    const filePath = path.join(projectPath, PROJECT_FILE_NAME);

    if (!fs.existsSync(filePath)) {
      dialog.showErrorBox('Błąd otwierania', `Wybrany folder nie jest poprawnym projektem (brak pliku ${PROJECT_FILE_NAME}).`);
      return null;
    }

    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      return { projectPath, content };
    } catch (error) {
      console.error('Błąd podczas odczytu pliku:', error);
      dialog.showErrorBox('Błąd odczytu', 'Nie udało się otworzyć pliku.');
    }
  }
  return null;
}

/**
 * Creates a directory if it does not already exist.
 * @param {string} directoryPath - The absolute path of the directory to create.
 * @returns {boolean} - True if successful or directory already exists, false on error.
 */
function createDirectory(directoryPath) {
  try {
    if (!fs.existsSync(directoryPath)) {
      // Używamy recursive: true, aby bezpiecznie tworzyć zagnieżdżone foldery
      fs.mkdirSync(directoryPath, { recursive: true });
    }
    return true;
  } catch (error) {
    console.error('Błąd podczas tworzenia folderu:', error);
    dialog.showErrorBox('Błąd tworzenia folderu', 'Nie udało się utworzyć folderu.');
    return false;
  }
}

/**
 * Copies a file from a source path to a destination path.
 * @param {string} src - The source file path.
 * @param {string} dest - The destination file path.
 * @returns {boolean} - True if successful, false on error.
 */
function copyFile(src, dest) {
  try {
    console.log("File path:", src);
    fs.copyFileSync(src, dest);
    return true;
  } catch (error) {
    console.error('Błąd podczas kopiowania pliku:', error);
    dialog.showErrorBox('Błąd kopiowania', 'Nie udało się skopiować pliku.');
    return false;
  }
}

/**
 * Downloads an image from a URL and saves it to a destination path.
 * @param {string} url - The URL of the image to download.
 * @param {string} dest - The destination file path.
 * @returns {Promise<boolean>} - True if successful, false on error.
 */
function downloadImage(url, dest) {
  return new Promise((resolve) => {
    const request = net.request(url);

    request.on('response', (response) => {
      if (response.statusCode !== 200) {
        console.error(`Błąd pobierania obrazu: Status ${response.statusCode}`);
        dialog.showErrorBox('Błąd pobierania', `Nie udało się pobrać obrazu. Serwer odpowiedział kodem: ${response.statusCode}`);
        resolve(false);
        return;
      }

      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));

      response.on('end', () => {
        try {
          const buffer = Buffer.concat(chunks);
          fs.writeFileSync(dest, buffer);
          resolve(true);
        } catch (error) {
          console.error('Błąd podczas zapisu pobranego pliku:', error);
          dialog.showErrorBox('Błąd zapisu', 'Nie udało się zapisać pobranego obrazu.');
          resolve(false);
        }
      });

      response.on('error', () => resolve(false));
    });

    request.on('error', () => resolve(false));
    request.end();
  });
}

/**
 * Saves a base64 encoded image to a file.
 * @param {string} filePath - The absolute path to save the file to.
 * @param {string} base64Data - The base64 encoded image data.
 * @returns {boolean} - True if successful, false on error.
 */
function saveBase64Image(filePath, base64Data) {
    try {
        const buffer = Buffer.from(base64Data, 'base64');
        fs.writeFileSync(filePath, buffer);
        return true;
    } catch (error) {
        console.error('Błąd zapisu obrazu z base64:', error);
        dialog.showErrorBox('Błąd zapisu obrazu', 'Nie udało się zapisać obrazu.');
        return false;
    }
}

/**
 * Retrieves a list of image files from project folders within the store directory.
 * @returns {Promise<string[]>} - A promise that resolves to an array of relative image paths.
 */
async function getImageFiles() {
    const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg'];
    let imagePaths = [];

    console.log('DEBUG: getImageFiles - storePath:', storePath);

    try {
        const projectFolders = await fs.promises.readdir(storePath, { withFileTypes: true });
        console.log('DEBUG: getImageFiles - Found project folders:', projectFolders.map(f => f.name));

        for (const folder of projectFolders) {
            if (folder.isDirectory()) {
                const imagesFolderPath = path.join(storePath, folder.name, 'images');
                console.log('DEBUG: getImageFiles - Checking images folder:', imagesFolderPath);
                try {
                    const imageFiles = await fs.promises.readdir(imagesFolderPath, { withFileTypes: true });
                    console.log(`DEBUG: getImageFiles - Found image files in ${folder.name}/images:`, imageFiles.map(f => f.name));

                    for (const file of imageFiles) {
                        if (file.isFile() && imageExtensions.includes(path.extname(file.name).toLowerCase())) {
                            const relativePath = path.join(folder.name, 'images', file.name);
                            imagePaths.push(relativePath);
                            console.log('DEBUG: getImageFiles - Added image:', relativePath);
                        }
                    }
                } catch (err) {
                    // Ignore if images folder doesn't exist for a project
                    if (err.code !== 'ENOENT') {
                        console.error(`Błąd podczas odczytu folderu obrazów dla ${folder.name}:`, err);
                    } else {
                        console.log(`DEBUG: getImageFiles - No images folder for ${folder.name}, ignoring.`);
                    }
                }
            }
        }
    } catch (error) {
        console.error('Błąd podczas odczytu folderu store:', error);
    }
    console.log('DEBUG: getImageFiles - Final imagePaths:', imagePaths);
    return imagePaths;
}

/**
 * Retrieves separated image files from current project and other projects, avoiding duplicates.
 * @param {string} currentProjectPath - The absolute path to the current project folder.
 * @returns {Promise<{currentProject: string[], otherProjects: string[]}>} - A promise that resolves to an object with separated image arrays.
 */
async function getSeparatedImageFiles(currentProjectPath) {
    const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg'];
    let currentProjectImages = [];
    let otherProjectsImages = [];
    let currentProjectImageInfo = new Map(); // To track filename and size from current project
    let otherProjectsImageInfo = new Map(); // To track filename and size from other projects

    // Extract current project name from path
    const currentProjectName = currentProjectPath ? path.basename(currentProjectPath) : null;

    try {
        const projectFolders = await fs.promises.readdir(storePath, { withFileTypes: true });
        
        // Batch process all image folders to reduce I/O operations
        const imageProcessingPromises = [];
        
        // First pass: collect images from current project
        if (currentProjectName) {
            const currentProjectImagesPath = path.join(storePath, currentProjectName, 'images');
            imageProcessingPromises.push(
                processProjectImages(currentProjectImagesPath, currentProjectName, true, imageExtensions)
            );
        }

        // Second pass: collect images from other projects
        for (const folder of projectFolders) {
            if (folder.isDirectory() && folder.name !== currentProjectName) {
                const imagesFolderPath = path.join(storePath, folder.name, 'images');
                imageProcessingPromises.push(
                    processProjectImages(imagesFolderPath, folder.name, false, imageExtensions)
                );
            }
        }
        
        // Process all projects in parallel
        const allProjectResults = await Promise.allSettled(imageProcessingPromises);
        
        // Separate current project results from other projects
        allProjectResults.forEach((result, index) => {
            if (result.status === 'fulfilled' && result.value) {
                const { projectName, images, isCurrentProject } = result.value;
                
                if (isCurrentProject) {
                    // Process current project images
                    images.forEach(imageInfo => {
                        const relativePath = path.join(projectName, 'images', imageInfo.name);
                        currentProjectImages.push(relativePath);
                        currentProjectImageInfo.set(imageInfo.name, {
                            name: imageInfo.name,
                            size: imageInfo.size
                        });
                    });
                } else {
                    // Process other project images with duplicate checking
                    images.forEach(imageInfo => {
                        // Check if file with same name and size exists in current project
                        const existingImageInCurrent = currentProjectImageInfo.get(imageInfo.name);
                        const isDuplicateOfCurrent = existingImageInCurrent && existingImageInCurrent.size === imageInfo.size;
                        
                        // Check if file with same name and size already exists in other projects
                        const existingImageInOther = otherProjectsImageInfo.get(imageInfo.name);
                        const isDuplicateOfOther = existingImageInOther && existingImageInOther.size === imageInfo.size;
                        
                        if (!isDuplicateOfCurrent && !isDuplicateOfOther) {
                            const relativePath = path.join(projectName, 'images', imageInfo.name);
                            otherProjectsImages.push(relativePath);
                            
                            // Track this image for future duplicate checking
                            otherProjectsImageInfo.set(imageInfo.name, {
                                name: imageInfo.name,
                                size: imageInfo.size
                            });
                        }
                    });
                }
            }
        });
        
    } catch (error) {
        console.error('Błąd podczas odczytu folderu store:', error);
    }
    
    return {
        currentProject: currentProjectImages,
        otherProjects: otherProjectsImages
    };
}

// Helper function to process images from a single project folder
async function processProjectImages(imagesFolderPath, projectName, isCurrentProject, imageExtensions) {
    try {
        // Check if images folder exists
        const folderExists = await fs.promises.access(imagesFolderPath).then(() => true).catch(() => false);
        if (!folderExists) {
            return { projectName, images: [], isCurrentProject };
        }
        
        // Read all files in the images folder
        const imageFiles = await fs.promises.readdir(imagesFolderPath, { withFileTypes: true });
        
        // Filter image files and get their stats in parallel
        const validImageFiles = imageFiles.filter(file => 
            file.isFile() && imageExtensions.includes(path.extname(file.name).toLowerCase())
        );
        
        // Get file stats for all valid images in parallel
        const imageStatsPromises = validImageFiles.map(async (file) => {
            try {
                const absolutePath = path.join(imagesFolderPath, file.name);
                const stats = await fs.promises.stat(absolutePath);
                return {
                    name: file.name,
                    size: stats.size
                };
            } catch (err) {
                console.warn(`Nie można odczytać statystyk pliku ${file.name}:`, err);
                return null;
            }
        });
        
        const imageStats = await Promise.all(imageStatsPromises);
        const validImages = imageStats.filter(stat => stat !== null);
        
        return {
            projectName,
            images: validImages,
            isCurrentProject
        };
        
    } catch (err) {
        if (err.code !== 'ENOENT') {
            console.error(`Błąd podczas odczytu folderu obrazów dla ${projectName}:`, err);
        }
        return { projectName, images: [], isCurrentProject };
    }
}

/**
 * Calculates the SHA256 hash of a file.
 * @param {string} filePath - The absolute path to the file.
 * @returns {Promise<string>} - A promise that resolves with the SHA256 hash.
 */
function calculateFileHash(filePath) {
    return new Promise((resolve, reject) => {
        const hash = crypto.createHash('sha256');
        const stream = fs.createReadStream(filePath);
        stream.on('data', chunk => hash.update(chunk));
        stream.on('end', () => resolve(hash.digest('hex')));
        stream.on('error', err => reject(err));
    });
}

/**
 * Calculates the SHA256 hash of a buffer.
 * @param {Buffer} buffer - The buffer to hash.
 * @returns {string} - The SHA256 hash.
 */
function calculateBufferHash(buffer) {
    return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Retrieves templates from all projects except the current one
 * @param {string} currentProjectPath - The absolute path to the current project
 * @returns {Promise<Array>} An array of template objects from other projects
 */
async function getAllProjectTemplates(currentProjectPath) {
    const templates = [];
    const currentProjectName = currentProjectPath ? path.basename(currentProjectPath) : null;

    try {
        const projectFolders = await fs.promises.readdir(storePath, { withFileTypes: true });
        
        for (const folder of projectFolders) {
            if (folder.isDirectory() && folder.name !== currentProjectName) {
                const templatesPath = path.join(storePath, folder.name, 'templates');
                
                try {
                    const templateFiles = await fs.promises.readdir(templatesPath, { withFileTypes: true });
                    
                    for (const file of templateFiles) {
                        if (file.isFile() && path.extname(file.name) === '.json') {
                            try {
                                const templatePath = path.join(templatesPath, file.name);
                                const stats = await fs.promises.stat(templatePath);
                                const content = await fs.promises.readFile(templatePath, 'utf-8');
                                
                                templates.push({
                                    projectName: folder.name,
                                    fileName: file.name,
                                    modifiedTime: stats.mtime.getTime(),
                                    data: JSON.parse(content)
                                });
                            } catch (err) {
                                console.warn(`Nie można odczytać szablonu ${file.name}:`, err);
                            }
                        }
                    }
                } catch (err) {
                    if (err.code !== 'ENOENT') {
                        console.error(`Błąd podczas odczytu folderu szablonów dla ${folder.name}:`, err);
                    }
                }
            }
        }
    } catch (error) {
        console.error('Błąd podczas odczytu folderu store:', error);
    }
    
    return templates;
}

/**
 * Checks if an image with the same content already exists in the project's images folder.
 * If it exists, returns the relative path to the existing image. Otherwise, saves the new image
 * and returns its relative path.
 * @param {string} currentProjectPath - The absolute path to the current project folder.
 * @param {object} imageData - Object containing image data (either filePath or base64Data).
 * @param {string} [imageData.filePath] - Absolute path to the source file (for local file drops).
 * @param {string} [imageData.base64Data] - Base64 encoded image data (for data URL drops).
 * @param {string} [imageData.url] - URL of the image (for web image drops).
 * @param {string} originalFileName - The original file name or a suggested name.
 * @returns {Promise<string|null>} - Relative path to the image within the project, or null on error.
 */
async function checkAndSaveImage(currentProjectPath, imageData, originalFileName) {
    if (!currentProjectPath) {
        dialog.showErrorBox('Błąd zapisu obrazu', 'Nie można zapisać obrazu: brak otwartego projektu.');
        return null;
    }

    const imagesDir = path.join(currentProjectPath, 'images');
    if (!fs.existsSync(imagesDir)) {
        fs.mkdirSync(imagesDir, { recursive: true });
    }

    let newImageBuffer = null;
    let newImageHash = null;
    let newFileExtension = '';

    if (imageData.filePath) {
        // Local file drop
        newImageBuffer = fs.readFileSync(imageData.filePath);
        newImageHash = calculateBufferHash(newImageBuffer);
        newFileExtension = path.extname(imageData.filePath);
    } else if (imageData.base64Data) {
        // Base64 data drop
        newImageBuffer = Buffer.from(imageData.base64Data, 'base64');
        newImageHash = calculateBufferHash(newImageBuffer);
        const matches = imageData.base64Data.match(/^data:(.+);base64,.*$/);
        if (matches) newFileExtension = '.' + matches[1].split('/')[1];
    } else if (imageData.url) {
        // Web URL drop (needs to be downloaded first to get hash)
        // For simplicity, we'll download and then hash. A more optimized approach
        // might involve hashing on the fly during download if supported.
        try {
            if (imageData.url.startsWith('data:')) {
                const parts = imageData.url.split(';base64,');
                if (parts.length > 1) {
                    newImageBuffer = Buffer.from(parts[1], 'base64');
                    newImageHash = calculateBufferHash(newImageBuffer);
                    const mimeType = parts[0].substring('data:'.length);
                    newFileExtension = '.' + mimeType.split('/')[1];
                }
            } else {
                const response = await net.fetch(imageData.url);
                if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
                newImageBuffer = Buffer.from(await response.arrayBuffer());
                newImageHash = calculateBufferHash(newImageBuffer);
                newFileExtension = path.extname(new URL(imageData.url).pathname);
            }
        } catch (error) {
            console.error('Błąd pobierania obrazu do haszowania:', error);
            dialog.showErrorBox('Błąd pobierania', 'Nie udało się pobrać obrazu do weryfikacji.');
            return null;
        }
    }

    if (!newImageHash) {
        dialog.showErrorBox('Błąd obrazu', 'Nie można przetworzyć danych obrazu.');
        return null;
    }

    // Check for existing images with the same hash
    const existingFiles = fs.readdirSync(imagesDir);
    for (const fileName of existingFiles) {
        const filePath = path.join(imagesDir, fileName);
        try {
            const fileHash = await calculateFileHash(filePath);
            if (fileHash === newImageHash) {
                console.log(`Znaleziono duplikat obrazu: ${fileName}. Używam istniejącej ścieżki.`);
                return path.join('images', fileName);
            }
        } catch (err) {
            console.warn(`Nie można obliczyć hasha dla pliku ${fileName}:`, err);
            // Continue to next file if hash calculation fails
        }
    }

    // If no duplicate found, save the new image
    let finalFileName = originalFileName || `${Date.now()}${newFileExtension || '.png'}`;
    let finalFilePath = path.join(imagesDir, finalFileName);
    let counter = 1;
    while (fs.existsSync(finalFilePath)) {
        const name = path.basename(originalFileName || `${Date.now()}`, newFileExtension);
        finalFileName = `${name}_${counter++}${newFileExtension || '.png'}`;
        finalFilePath = path.join(imagesDir, finalFileName);
    }

    try {
        fs.writeFileSync(finalFilePath, newImageBuffer);
        console.log(`Zapisano nowy obraz: ${finalFileName}`);
        return path.join('images', finalFileName);
    } catch (error) {
        console.error('Błąd podczas zapisu nowego obrazu:', error);
        dialog.showErrorBox('Błąd zapisu', 'Nie udało się zapisać nowego obrazu.');
        return null;
    }
}

function openProjectAtPath(projectPath) {
    if (!projectPath || !fs.existsSync(projectPath)) {
        console.error('Ścieżka projektu nie istnieje:', projectPath);
        return null;
    }
    
    try {
        const filePath = path.join(projectPath, PROJECT_FILE_NAME);
        if (!fs.existsSync(filePath)) {
            console.error('Plik projektu nie istnieje:', filePath);
            return null;
        }
        
        const content = fs.readFileSync(filePath, 'utf-8');
        return { projectPath, content };
    } catch (error) {
        console.error('Błąd podczas otwierania projektu z ścieżki:', error);
        return null;
    }
}

module.exports = {
    initialize, 
    saveProject, 
    saveAsNewProject, 
    createEmptyProject,
    openProject, 
    openProjectAtPath,
    createDirectory, 
    copyFile, 
    downloadImage, 
    saveBase64Image, 
    getImageFiles, 
    getSeparatedImageFiles,
    checkAndSaveImage, 
    calculateFileHash, 
    calculateBufferHash,
    getAllProjectTemplates,
    getStorePath: function() {
        return storePath;
    },
    updateLastProject: function(projectPath) {
        try {
            const configFilePath = path.join(storePath, 'config.json');
            if (fs.existsSync(configFilePath)) {
                const configData = fs.readFileSync(configFilePath, 'utf-8');
                const config = JSON.parse(configData);
                
                // Update lastProject field
                config.lastProject = projectPath;
                config.lastModified = new Date().toISOString();
                
                // Write updated config back to file
                fs.writeFileSync(configFilePath, JSON.stringify(config, null, 2), 'utf-8');
                console.log('Zaktualizowano lastProject w config.json:', projectPath);
            } else {
                console.warn('Plik config.json nie istnieje w folderze store');
            }
        } catch (error) {
            console.error('Błąd podczas aktualizacji lastProject w config.json:', error);
        }
    }
};