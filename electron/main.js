const { app, BrowserWindow, ipcMain, Menu, protocol, net, dialog } = require('electron');
const path = require('path');
const url = require('url');
const fs = require('fs');
const fileManager = require('./file-manager');

let mainWindow;
let mainCurrentProjectPath = null;

const isDevMode = true; // Ustaw na false dla wersji produkcyjnej

// Włącz debugowanie Electron tylko w trybie deweloperskim
if (isDevMode) {
  try {
    // Dynamiczny require, aby uniknąć błędów w wersji produkcyjnej
    const debug = require('electron-debug');
    debug();
  } catch (e) {
    console.warn('Nie można załadować electron-debug:', e.message);
  }
}

// Zarejestruj niestandardowy protokół, aby bezpiecznie ładować zasoby projektu.
// Musi to być zrobione przed zdarzeniem 'ready' aplikacji.
protocol.registerSchemesAsPrivileged([
  { scheme: 'project-asset', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }
]);

function createWindow() {
  console.log('Tworzenie nowego okna...');
  try {
    // Ustawienia okna
    const windowOptions = {
      width: 1280,
      height: 800,
      show: true, // Pokaż okno od razu dla testów
      frame: false, // Usuń domyślny pasek tytułowy
      titleBarStyle: 'hidden', // Ukryj pasek tytułowy
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false,
        nodeIntegrationInWorker: true,
        webSecurity: true, // Zawsze włączone dla bezpieczeństwa
        devTools: isDevMode // DevTools dostępne tylko w trybie deweloperskim
      }
    };

    console.log('Opcje okna:', JSON.stringify(windowOptions, null, 2));
    
    // Utwórz okno przeglądarki
    mainWindow = new BrowserWindow(windowOptions);
    
    console.log('Okno utworzone, ustawianie zdarzeń...');
    console.log('Referencja do okna:', mainWindow);
    console.log('ID okna:', mainWindow.id);

    // Dodatkowe logowanie dla debugowania
    mainWindow.on('show', () => {
      console.log('Zdarzenie show wywołane');
    });
    
    mainWindow.on('hide', () => {
      console.log('Zdarzenie hide wywołane');
    });
    
    mainWindow.on('focus', () => {
      console.log('Zdarzenie focus wywołane');
    });
    
    mainWindow.on('blur', () => {
      console.log('Zdarzenie blur wywołane');
    });
    
    mainWindow.on('closed', () => {
      console.log('Zdarzenie closed wywołane');
    });

    // Pokaż okno, gdy będzie gotowe
    mainWindow.once('ready-to-show', () => {
      console.log('Zdarzenie ready-to-show wywołane');
      try {
        console.log('Pokazywanie okna...');
        mainWindow.show();
        mainWindow.focus();
        console.log('Okno powinno być widoczne');
        
        // Sprawdź czy okno jest widoczne
        console.log('Czy okno jest widoczne?', mainWindow.isVisible());
        console.log('Czy okno jest skupione?', mainWindow.isFocused());
        
        // Dodatkowe informacje o oknie
        console.log('Pozycja okna:', mainWindow.getPosition());
        console.log('Rozmiar okna:', mainWindow.getSize());
      } catch (e) {
        console.error('Błąd podczas pokazywania okna:', e);
      }
    });
    
    // Fallback: Pokaż okno po 1 sekundzie jeśli ready-to-show nie zadziała
    setTimeout(() => {
      if (mainWindow) {
        console.log('Fallback: Sprawdzanie stanu okna po upływie czasu');
        console.log('Okno istnieje:', !!mainWindow);
        console.log('Czy okno jest widoczne?', mainWindow.isVisible ? mainWindow.isVisible() : 'isVisible not available');
        
        if (!mainWindow.isVisible || !mainWindow.isVisible()) {
          console.log('Fallback: Pokazywanie okna po upływie czasu');
          try {
            mainWindow.show();
            mainWindow.focus();
            console.log('Fallback: Okno powinno być teraz widoczne');
          } catch (e) {
            console.error('Błąd podczas pokazywania okna (fallback):', e);
          }
        } else {
          console.log('Fallback: Okno jest już widoczne');
        }
      } else {
        console.log('Fallback: Okno nie istnieje');
      }
    }, 1000);
    
    // Obsługa błędów
    mainWindow.on('error', (error) => {
      console.error('Błąd okna:', error);
    });

    // Obsługa błędów ładowania
    mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
      console.error('Błąd ładowania:', errorCode, errorDescription);
      dialog.showErrorBox('Błąd ładowania', `Nie można załadować aplikacji: ${errorDescription}`);
    });
    // Ścieżka do pliku HTML
    let indexPath;
    if (app.isPackaged) {
      // In packaged app, files are in resources/app.asar or resources/app.asar.unpacked
      console.log('App is packaged, looking for files in ASAR');
      indexPath = path.join(process.resourcesPath, 'app.asar', 'src', 'index.html');
      console.log('Looking for indexPath in packaged app:', indexPath);
    } else {
      // In development
      console.log('App is in development mode');
      indexPath = path.join(__dirname, '..', 'src', 'index.html');
      console.log('Looking for indexPath in development:', indexPath);
    }
    
    console.log('Ładowanie pliku:', indexPath);
    console.log('Czy plik istnieje:', fs.existsSync(indexPath));

    // Sprawdź czy plik istnieje
    if (!fs.existsSync(indexPath)) {
      const errorMsg = `Nie znaleziono pliku: ${indexPath}`;
      console.error(errorMsg);
      if (app.isReady()) {
        dialog.showErrorBox('Błąd aplikacji', errorMsg);
      } else {
        console.error('Aplikacja nie jest jeszcze gotowa do pokazania dialogu');
      }
      return;
    }

    // Załaduj plik index.html aplikacji.
    console.log('Próba załadowania pliku...');
    mainWindow.loadFile(indexPath).then(() => {
      console.log('Plik załadowany pomyślnie');
    }).catch(err => {
      console.error('Błąd ładowania pliku:', err);
      if (app.isReady()) {
        dialog.showErrorBox('Błąd ładowania', `Nie można załadować pliku: ${err.message}`);
      } else {
        console.error('Aplikacja nie jest jeszcze gotowa do pokazania dialogu');
      }
    });

    // Usuń menu aplikacji
    Menu.setApplicationMenu(null);

    // Otwórz narzędzia deweloperskie
    mainWindow.webContents.openDevTools({ mode: 'right' });
    mainWindow.webContents.on('did-finish-load', () => {
      console.log('Zawartość okna została załadowana');
      mainWindow.webContents.send('set-dev-mode', isDevMode);
    });
  } catch (error) {
    console.error('Błąd podczas tworzenia okna:', error);
    dialog.showErrorBox('Błąd aplikacji', `Nie można utworzyć okna: ${error.message}`);
  }
}

// Ta metoda zostanie wywołana, gdy Electron zakończy inicjalizację
// i będzie gotowy do tworzenia okien przeglądarki.
app.whenReady().then(() => {
  console.log('App is ready');
  console.log('__dirname:', __dirname);
  console.log('process.resourcesPath:', process.resourcesPath);
  console.log('app.getAppPath():', app.getAppPath());
  
  // In the packaged app, the structure is different
  // Resources are in app.asar or app.asar.unpacked
  let projectRootPath;
  if (app.isPackaged) {
    console.log('App is packaged');
    projectRootPath = path.join(process.resourcesPath, '..'); // Go up from resources to the app root
  } else {
    console.log('App is in development mode');
    projectRootPath = path.join(__dirname, '..'); // Zakładając, że electron/main.js jest w katalogu electron/ 
  }
  
  console.log('projectRootPath:', projectRootPath);
  
  fileManager.initialize(app, projectRootPath);
  // Ustawienie handlerów IPC

  // Obsługa niestandardowego protokołu
  protocol.handle('project-asset', (request) => {
    const relativePath = decodeURIComponent(request.url.slice('project-asset://'.length));
    let absolutePath = null;

    // Handle full paths that start with a project name (from other projects)
    const storePath = fileManager.getStorePath();
    const segments = relativePath.split(/[\/]/);

    // Check if the path starts with a project name
    const isOtherProjectPath = segments.length > 1 && fs.existsSync(path.join(storePath, segments[0]));

    if (isOtherProjectPath) {
      // For paths from other projects, resolve against the store root
      const potentialStorePath = path.join(storePath, relativePath);
      console.log('PROTOCOL HANDLER: Resolving other project path:', potentialStorePath);
      if (fs.existsSync(potentialStorePath)) {
        absolutePath = potentialStorePath;
      }
    } else if (mainCurrentProjectPath) {
      // For paths in current project, try current project first
      const potentialProjectPath = path.join(mainCurrentProjectPath, relativePath);
      console.log('PROTOCOL HANDLER: Resolving current project path:', potentialProjectPath);
      if (fs.existsSync(potentialProjectPath)) {
        absolutePath = potentialProjectPath;
      }
    }

    // If still not found, try store path as last resort
    if (!absolutePath) {
      const potentialStorePath = path.join(storePath, relativePath);
      console.log('PROTOCOL HANDLER: Attempting store path fallback:', potentialStorePath);
      if (fs.existsSync(potentialStorePath)) {
        absolutePath = potentialStorePath;
      }
    }

    console.log('PROTOCOL HANDLER: Final resolved path:', absolutePath);

    if (absolutePath) {
      return net.fetch(url.pathToFileURL(absolutePath).href);
    } else {
      console.error('PROTOCOL HANDLER: File not found:', relativePath);
      return new Response(null, { status: 404 });
    }

    if (absolutePath) {
      return net.fetch(url.pathToFileURL(absolutePath).href);
    } else {
      console.error('Błąd: Nie można załadować zasobu, plik nie istnieje:', relativePath);
      return new Response(null, { status: 404 });
    }
  });

  ipcMain.on('set-project-path', (event, projectPath) => {
    mainCurrentProjectPath = projectPath;
    // Persist last opened project immediately when renderer informs main process
    try {
      if (mainCurrentProjectPath) fileManager.updateLastProject(mainCurrentProjectPath);
    } catch (err) {
      console.error('Nie udało się zaktualizować lastProject przy set-project-path:', err);
    }
  });

  ipcMain.handle('save-project-dialog', (event, { projectPath, data }) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (projectPath) {
      const ok = fileManager.saveProject(projectPath, data);
      if (ok) {
        mainCurrentProjectPath = projectPath;
        try {
          fileManager.updateLastProject(projectPath);
        } catch (err) {
          console.error('Nie udało się zaktualizować lastProject po zapisie projektu:', err);
        }
      }
      return ok;
    } else {
      // Jeśli nie ma ścieżki, to znaczy "Zapisz jako"
      const newPath = fileManager.saveAsNewProject(window, data);
      if (newPath) {
        mainCurrentProjectPath = newPath;
        try {
          fileManager.updateLastProject(newPath);
        } catch (err) {
          console.error('Nie udało się zaktualizować lastProject po Save As:', err);
        }
      }
      return newPath;
    }
  });

  ipcMain.handle('save-as-project-dialog', (event, data) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    const newPath = fileManager.saveAsNewProject(window, data);
    if (newPath) {
      mainCurrentProjectPath = newPath;
      try {
        fileManager.updateLastProject(newPath);
      } catch (err) {
        console.error('Nie udało się zaktualizować lastProject po save-as:', err);
      }
    }
    return newPath;
  });

  // Utworzenie zupełnie nowego, pustego projektu (bez kopiowania danych)
  ipcMain.handle('create-empty-project', (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    const createdPath = fileManager.createEmptyProject(window);
    if (createdPath) {
      mainCurrentProjectPath = createdPath;
      try {
        fileManager.updateLastProject(createdPath);
      } catch (err) {
        console.error('Nie udało się zaktualizować lastProject po create-empty-project:', err);
      }
    }
    return createdPath;
  });

  ipcMain.handle('open-project-dialog', (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    const res = fileManager.openProject(window);
    if (res && res.projectPath) {
      mainCurrentProjectPath = res.projectPath;
      try {
        fileManager.updateLastProject(res.projectPath);
      } catch (err) {
        console.error('Nie udało się zaktualizować lastProject po open-project-dialog:', err);
      }
    }
    return res;
  });

  ipcMain.handle('open-project-at-path', (event, projectPath) => {
    const res = fileManager.openProjectAtPath(projectPath);
    if (res && res.projectPath) {
      mainCurrentProjectPath = res.projectPath;
      try {
        fileManager.updateLastProject(res.projectPath);
      } catch (err) {
        console.error('Nie udało się zaktualizować lastProject po open-project-at-path:', err);
      }
    }
    return res;
  });

  ipcMain.on('set-title', (event, title) => {
    const webContents = event.sender;
    const win = BrowserWindow.fromWebContents(webContents);
    win.setTitle(title);
  });

  ipcMain.handle('create-directory', (event, directoryPath) => {
    return fileManager.createDirectory(directoryPath);
  });

  ipcMain.handle('copy-file', (event, { src, dest }) => {
    return fileManager.copyFile(src, dest);
  });

  ipcMain.handle('download-image', (event, { url, dest }) => {
    return fileManager.downloadImage(url, dest);
  });

  ipcMain.handle('save-base64-image', (event, { filePath, data }) => {
    return fileManager.saveBase64Image(filePath, data);
  });

  ipcMain.handle('get-image-files', async () => {
    return fileManager.getImageFiles();
  });

  ipcMain.handle('get-separated-image-files', async () => {
    return fileManager.getSeparatedImageFiles(mainCurrentProjectPath);
  });

  ipcMain.handle('get-store-path', () => {
    return fileManager.getStorePath();
  });

  ipcMain.handle('get-config', () => {
    const storePath = fileManager.getStorePath();
    const configPath = path.join(storePath, 'config.json');
    if (fs.existsSync(configPath)) {
      const configData = fs.readFileSync(configPath, 'utf-8');
      return JSON.parse(configData);
    }
    return null;
  });

  ipcMain.handle('directory-exists', (event, directoryPath) => {
    return fs.existsSync(directoryPath);
  });

  ipcMain.handle('check-and-save-image', async (event, { currentProjectPath, imageData, originalFileName }) => {
    return fileManager.checkAndSaveImage(currentProjectPath, imageData, originalFileName);
  });

  // Handler do pobierania listy szablonów z aktualnego projektu
  // Handler do usuwania szablonu
  ipcMain.handle('delete-template', async (event, templatePath) => {
    try {
      if (!fs.existsSync(templatePath)) {
        throw new Error('Szablon nie istnieje');
      }
      
      fs.unlinkSync(templatePath);
      return true;
    } catch (error) {
      console.error('Błąd podczas usuwania szablonu:', error);
      dialog.showErrorBox('Błąd', `Nie udało się usunąć szablonu: ${error.message}`);
      return false;
    }
  });

  ipcMain.handle('get-project-templates', async (event) => {
    if (!mainCurrentProjectPath) {
      return [];
    }
    const templatesPath = path.join(mainCurrentProjectPath, 'templates');
    if (!fs.existsSync(templatesPath)) {
      return [];
    }

    try {
      const files = fs.readdirSync(templatesPath);
      const templates = [];

      for (const fileName of files) {
        if (fileName.endsWith('.json')) {
          const filePath = path.join(templatesPath, fileName);
          const stats = fs.statSync(filePath);
          const content = fs.readFileSync(filePath, 'utf-8');
          
          templates.push({
            fileName,
            modifiedTime: stats.mtime.toISOString(),
            data: JSON.parse(content)
          });
        }
      }

      return templates;
    } catch (error) {
      console.error('Błąd podczas wczytywania szablonów:', error);
      return [];
    }
  });

  ipcMain.handle('get-all-project-templates', async (event) => {
    try {
      if (!mainCurrentProjectPath) {
        return [];
      }
      return fileManager.getAllProjectTemplates(mainCurrentProjectPath);
    } catch (error) {
      console.error('Błąd podczas wczytywania szablonów z innych projektów:', error);
      return [];
    }
  });

  /**
   * Recursively finds all media paths within a template object.
   * @param {object} data The template data object.
   * @returns {string[]} A list of unique media paths found.
   */
  function findMediaPathsInTemplate(data) {
    const mediaPaths = new Set();
    // Regex to find image extensions, /images/ path, or data:image URI
    const mediaRegex = /(\.(?:png|jpg|jpeg|gif|webp|svg))|(\/images\/)|(data:image\/)/i;

    function traverse(value) {
      if (typeof value === 'string' && mediaRegex.test(value)) {
        mediaPaths.add(value);
      } else if (Array.isArray(value)) {
        value.forEach(traverse);
      } else if (typeof value === 'object' && value !== null) {
        Object.values(value).forEach(traverse);
      }
    }

    traverse(data);
    return Array.from(mediaPaths);
  }

  // Handler do zapisywania szablonu z innego projektu
  ipcMain.handle('save-template', async (event, { templatePath, data, sourceProjectPath }) => {
    try {
      // Upewnij się, że folder templates istnieje
      const templatesDir = path.dirname(templatePath);
      if (!fs.existsSync(templatesDir)) {
        fs.mkdirSync(templatesDir, { recursive: true });
      }
      
      const mediaPaths = findMediaPathsInTemplate(data);
      // Jeśli szablon pochodzi z innego projektu, skopiuj jego media.
      if (sourceProjectPath && mainCurrentProjectPath && sourceProjectPath !== mainCurrentProjectPath && mediaPaths.length > 0) {
        

        for (const mediaPath of mediaPaths) {
          // Ignoruj URLe danych i absolutne URL-e
          if (mediaPath.startsWith('data:') || mediaPath.startsWith('http')) {
            continue;
          }

          const sourceFile = path.join(sourceProjectPath, mediaPath);
          const destFile = path.join(mainCurrentProjectPath, mediaPath);
          console.log(`Kopiowanie pliku mediów z ${sourceFile} do ${destFile}`);

          try {
            if (fs.existsSync(sourceFile)) {
              const destDir = path.dirname(destFile);
              if (!fs.existsSync(destDir)) {
                fs.mkdirSync(destDir, { recursive: true });
              }
              // Używamy fileManager.copyFile, jeśli jest dostępny, lub fs.copyFileSync
              await fileManager.copyFile(sourceFile, destFile); 
              console.log(`Skopiowano plik: ${mediaPath}`);
            } else {
              console.warn(`Plik źródłowy mediów nie istnieje: ${sourceFile}`);
            }
          } catch (copyError) {
            console.error(`Nie udało się skopiować pliku ${mediaPath}:`, copyError);
            // Opcjonalnie: poinformuj użytkownika o błędzie
            dialog.showErrorBox('Błąd kopiowania pliku', `Nie udało się skopiować pliku: ${mediaPath}`);
          }
        }
      } else if (mediaPaths.length > 0) {
        console.log('Znaleziono następujące odwołania do mediów w szablonie:', mediaPaths);
      }
      

      // Zapisz szablon
      fs.writeFileSync(templatePath, JSON.stringify(data, null, 2), 'utf-8');
      
      // Powiadom renderer o zapisaniu szablonu
      event.sender.send('template-saved');
      
      return true;
    } catch (error) {
      console.error('Błąd podczas zapisywania szablonu:', error);
      return false;
    }
  });

  // Handler do zapisywania szablonów węzłów
  ipcMain.handle('save-node-template', (event, template) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!mainCurrentProjectPath) {
      dialog.showErrorBox('Błąd', 'Nie można zapisać szablonu - brak aktywnego projektu.');
      return null;
    }
    const templatesPath = path.join(mainCurrentProjectPath, 'templates');

    // Upewnij się, że folder templates istnieje
    try {
      if (!fs.existsSync(templatesPath)) {
        fs.mkdirSync(templatesPath, { recursive: true });
        console.log('Utworzono folder templates:', templatesPath);
      }
    } catch (error) {
      console.error('Błąd podczas tworzenia folderu templates:', error);
      dialog.showErrorBox('Błąd', `Nie udało się utworzyć folderu szablonów: ${error.message}`);
      return null;
    }
    
    // Pokaż dialog zapisu
    const savePath = dialog.showSaveDialogSync(window, {
      title: 'Zapisz szablon węzła',
      defaultPath: path.join(templatesPath, 'szablon.json'),
      filters: [{ name: 'Szablony JSON', extensions: ['json'] }],
      properties: ['showOverwriteConfirmation']
    });

    if (savePath) {
      try {
        // Upewnij się, że folder templates istnieje
        if (!fs.existsSync(templatesPath)) {
          fs.mkdirSync(templatesPath, { recursive: true });
        }
        
        // Zapisz szablon
        fs.writeFileSync(savePath, JSON.stringify(template, null, 2), 'utf-8');
        
        // Powiadom renderer o zapisaniu szablonu
        event.sender.send('template-saved');
        
        return savePath;
      } catch (error) {
        dialog.showErrorBox('Błąd', `Nie udało się zapisać szablonu: ${error.message}`);
        return null;
      }
    }
    return null;
  });

  if (isDevMode) {
    ipcMain.on('inspect-element', (event, { x, y }) => {
      const window = BrowserWindow.fromWebContents(event.sender);
      if (window) {
        window.webContents.inspectElement(x, y);
      }
    });
  }

   createWindow();
  app.on('activate', function () {
    // Na macOS często tworzy się ponownie okno w aplikacji, gdy
    // ikona w doku jest kliknięta, a nie ma innych otwartych okien.
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// IPC handlery dla kontroli okna
ipcMain.handle('window-minimize', () => {
  if (mainWindow) {
    mainWindow.minimize();
  }
});

ipcMain.handle('window-maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.handle('window-close', () => {
  if (mainWindow) {
    mainWindow.close();
  }
});

ipcMain.handle('window-is-maximized', () => {
  return mainWindow ? mainWindow.isMaximized() : false;
});

// Zapisz ostatni projekt przed zamknięciem aplikacji
app.on('before-quit', function () {
  if (mainCurrentProjectPath) {
    fileManager.updateLastProject(mainCurrentProjectPath);
  }
});

// Zamknij aplikację, gdy wszystkie okna są zamknięte (z wyjątkiem macOS).
app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});
