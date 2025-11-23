import * as screenshotWindow from './tools/screenshotWindow';
import ollama from 'ollama';
import { execSync } from 'child_process';
import { MonitorServer } from './tools/MonitorServer';

const log: string[] = [];
const commandHistory: string[] = [];
const monitorServer = new MonitorServer(3000);

async function getImageDescriptionAndText(): Promise<string> {
  const screenshot = await screenshotWindow.screenshotWindowByTitleSubstring('emulation');

  monitorServer.updateScreenshot(screenshot);

  const imageText = await ollama.chat({
    model: 'deepseek-ocr:latest',
    messages: [
      {
        role: 'user',
        content: 'Extract all the text present in the image.',
        images: [screenshot],
      },
    ],
  });
  /*const imageDescription = await ollama.chat({
    model: 'qwen3-vl:4b',
    messages: [
      {
        role: 'user',
        content:
          'Describe the content of the retro pixel art image in the center. Dont include what kind of style is it, or anything else. Just what contains the image.',
        images: [screenshot],
      },
    ],
  });*/
  return imageText.message.content;
}

async function getNextCommand(imageDescriptionAndText: string): Promise<string> {
  const commandResponse = await ollama.chat({
    model: 'gpt-oss:20b',
    think: 'medium',
    messages: [
      {
        role: 'system',
        content: `Eres un jugador de aventuras conversacionales clásicas. Respondes SOLO con comandos cortos en español (máximo 2-3 palabras).
Ejemplos de comandos válidos:
- para moverse por el mapa = norte, sur, este, oeste, n, s, e, o
- para obtener mas detalles del luegar donde estas = d
- para examinar objetos = examina [objeto]
- para coger objetos = coge [objeto]
- para usar objetos = usa [objeto]
- para pulsar botones o interruptores = pulsa [objeto]
- para mirar dentro de contenedores = mira [objeto]
- para abrir puertas o contenedores = abre [objeto]
- para cerrar puertas o contenedores = cierra [objeto]
- para ver tu inventario = inventario
- para hablar con personajes = habla [personaje]
- para leer objetos = lee [objeto]
- para buscar objetos en el entorno = busca [objeto]
- para combinar objetos = combina [objeto1] con [objeto2]
- para equiparte con un objeto = equipa [objeto]
- para usar un objeto contigo mismo = usa [objeto] contigo mismo
- etc...
No uses infinitivos examinar, coger, usar, abrir, cerrar, mirar, etc.. usa el imperativo directo ej: "examina puerta", "coge llave", "usa linterna", "abre cajon"
NO uses frases completas. NO expliques tus acciones. Solo responde con el comando.
Cuando te muevas usa el comando "d" para tener mas detalles del lugar.`,
      },
      {
        role: 'user',
        content: log.join('\n'),
      },
      {
        role: 'user',
        content: `Basándote en esta información del juego, decide qué comando dar para explorar y avanzar:

${imageDescriptionAndText}

Responde SOLO con el comando (verbo o verbo + objeto):`,
      },
    ],
  });
  return commandResponse.message.content.trim();
}

async function typeCommandToWindow(command: string): Promise<void> {
  try {
    const windowId = execSync('xdotool search --name "emulation"', { encoding: 'utf-8' })
      .trim()
      .split('\n')[0];
    execSync(`xdotool windowactivate --sync ${windowId}`);
    await new Promise((resolve) => setTimeout(resolve, 800));
    execSync(`xdotool type --window ${windowId} --delay 250 "${command}"`);
    await new Promise((resolve) => setTimeout(resolve, 500));
    execSync(`xdotool key --window ${windowId} Return`);
    execSync(`xdotool key --window ${windowId} Return`);
    execSync(`xdotool key --window ${windowId} Return`);
  } catch (error) {
    console.error('Error typing command to window:', error);
  }
}

async function addToLog(entry: string): Promise<void> {
  const entries = entry.split('\n');
  entries.pop();
  const newEntries: string[] = [];
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i]!.trim() === '') continue;
    if (entries[i]!.trim() === '>>>') break;
    newEntries.unshift(entries[i]!.trim());
  }
  for (const e of newEntries) {
    log.push(e);
    monitorServer.addLog(e);
  }
}

async function main() {
  await monitorServer.start();

  while (true) {
    let result: string = await getImageDescriptionAndText();

    await addToLog(result);

    console.log('Log lines:', log.length);
    const command = await getNextCommand(result);
    commandHistory.push(command);

    await typeCommandToWindow(command);
    await new Promise((resolve) => setTimeout(resolve, 10000));
  }
}

main().catch(console.error);
