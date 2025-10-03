import fs from "fs";
import csvParser from "csv-parser";
import sgMail from "@sendgrid/mail";
import path from "path";
import dotenv from "dotenv";

dotenv.config(); // Carga las variables desde .env

sgMail.setApiKey(process.env.SENDGRID_API_KEY || "");

const TEMPLATE_ID = "d-7079f5d2dbd34d8999c10e94b438dee9";
const FROM_EMAIL = "henry@atlas.red";
const BATCH_SIZE = 1000;
const ERROR_LOG_FILE = path.join(__dirname, "errors.txt");
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const instagramIcon = fs.readFileSync('./icons/instagram.png').toString('base64');
const youtubeIcon = fs.readFileSync('./icons/youtube.png').toString('base64');
const linkedinIcon = fs.readFileSync('./icons/linkedin.png').toString('base64');
const pinIcon = fs.readFileSync('./icons/map-pin.png').toString('base64');
const emailIcon = fs.readFileSync('./icons/mail.png').toString('base64');
const fileContent = fs.readFileSync('./attachments/RED_Atlas_Advertising.pdf').toString('base64');


interface Contact {
    email: string;
    name: string;
    city: string;
}

const readCsv = (filePath: string): Promise<Contact[]> => {
    return new Promise((resolve, reject) => {
        const results: Contact[] = [];
        fs.createReadStream(filePath)
            .pipe(csvParser({ separator: ";", skipLines: 0 }))
            .on("data", (data) => {
                // El CSV tiene formato name;email, pero el campo name tiene un BOM invisible
                // Buscar el campo name que puede tener caracteres invisibles
                const nameKey = Object.keys(data).find(key => key.toLowerCase().includes('name'));
                const email = data.email || data.Email;
                const name = nameKey ? data[nameKey] : '';
                
                // Validación: solo agregar si hay email válido
                if (email && email.trim() && email.includes('@')) {
                    const contact = { 
                        email: email.trim(), 
                        name: name ? name.trim() : "",
                        city: data.city ? `de ${data.city.trim()}` : ""
                    };
                    console.log(`📧 Leyendo contacto: ${contact.email} - Nombre: "${contact.name}" - Ciudad: "${contact.city}"`);
                    results.push(contact);
                } else {
                    console.log(`⚠️ Saltando registro inválido:`, data);
                }
            })
            .on("end", () => {
                console.log(`📊 Total de contactos leídos: ${results.length}`);
                console.log(`📋 Primeros 3 contactos:`, results.slice(0, 3));
                resolve(results);
            })
            .on("error", reject);
    });
};

const chunkArray = <T>(arr: T[], size: number): T[][] => {
    const result: T[][] = [];
    for (let i = 0; i < arr.length; i += size) {
        result.push(arr.slice(i, i + size));
    }
    return result;
};

const logErrorToFile = (
    batchNumber: number,
    contacts: Contact[],
    error: any
) => {
    const timestamp = new Date().toISOString();
    const errorEntry = `
[${timestamp}] ❌ Error en batch #${batchNumber}
→ Contactos:
${contacts.map((c) => `   - ${c.email}`).join("\n")}
→ Detalle: ${JSON.stringify(error.response?.body || error.message, null, 2)}
------------------------------------------------------------\n`;

    fs.appendFileSync(ERROR_LOG_FILE, errorEntry, "utf-8");
};

const sendBatch = async (contacts: Contact[], batchNumber: number) => {
    const messages = contacts.map((c) => {
        const message = {
            to: c.email,
            from: { email: FROM_EMAIL, name: "Henry" },
            /* cc: "alberto.ortiz-quiles@atlas.red", */
            templateId: TEMPLATE_ID,
            asm: {
                groupId: 119472,
            },
            dynamic_template_data: {
                name: c.name || "",
                city: c.city || "",
            },
            attachments: [
                 /* {
                  content: instagramIcon,
                  filename: 'instagram.png',
                  type: 'image/png',
                  disposition: 'inline',
                  content_id: 'icon-instagram',
                },
                {
                  content: youtubeIcon,
                  filename: 'youtube.png',
                  type: 'image/png',
                  disposition: 'inline',
                  content_id: 'icon-youtube',
                },
                {
                  content: linkedinIcon,
                  filename: 'linkedin.png',
                  type: 'image/png',
                  disposition: 'inline',
                  content_id: 'icon-linkedin',
                },
                {
                    content: emailIcon,
                    filename: 'mail.png',
                    type: 'image/png',
                    disposition: 'inline',
                    content_id: 'icon-email',
                },
                {
                    content: pinIcon,
                    filename: 'map-pin.png',
                    type: 'image/png',
                    disposition: 'inline',
                    content_id: 'icon-pin',
                },  */
                /* {
                    content: fileContent,           
                    filename: 'RED_Atlas_Advertising.pdf',         
                    type: 'application/pdf',          
                    disposition: 'attachment'         
                  } */
              ],
        };
        
        console.log(`📤 Preparando mensaje para ${c.email} con nombre: "${c.name}" y ciudad: "${c.city}"`);
        console.log(`📋 Dynamic template data:`, message.dynamic_template_data);
        
        return message;
    });

    try {
        await sgMail.send(messages, true);
        console.log(
            `✅ Batch #${batchNumber} enviado con ${contacts.length} correos.`
        );
    } catch (err: any) {
        console.error(
            `❌ Error en batch #${batchNumber}:`,
            err.response?.body || err.message
        );
        logErrorToFile(batchNumber, contacts, err);
    }
};

const main = async () => {
    const contacts = await readCsv("testemails.csv"); // Archivo con name, email y city
    const batches = chunkArray(contacts, BATCH_SIZE);
    for (let i = 0; i < batches.length; i++) {
        await sendBatch(batches[i], i + 1);
        if (i < batches.length - 1) {
            console.log("⌛ Esperando 2 minutos antes del próximo batch...");
            await sleep(120000);
        }
    }

    console.log("🚀 Todos los correos enviados.");
};

main().catch(console.error);