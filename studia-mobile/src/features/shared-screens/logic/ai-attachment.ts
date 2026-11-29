// ai-attachment.ts — pick the one file a chat message can carry: a PDF or a JPG/PNG image.
// Images are resized and re-encoded first, which keeps the upload small and drops EXIF data such as
// GPS position. The server checks the bytes, the size and the folder again (studia-api).
import * as DocumentPicker from "expo-document-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import type { Attachment } from "@/core/types/content";
import { ATTACHMENT_EXTENSIONS, IMAGE_MIME_TYPES, fileExtension, toAttachment, validateFile, type FilePolicy } from "@/shared/utils/file";
import { newId } from "@/shared/utils/id";

export const MAX_CHAT_FILE_BYTES = 10 * 1024 * 1024;
const IMAGE_PX = 1600;

export type ChatAttachment = Attachment & {
  uri: string;
  mimeType: "application/pdf" | "image/jpeg" | "image/png";
};

const POLICY: FilePolicy = {
  kinds: ["pdf", "image"],
  maxBytes: MAX_CHAT_FILE_BYTES,
  rejectMessage: "Only PDF files and JPG or PNG images can be attached.",
  mimeTypes: ["application/pdf", ...IMAGE_MIME_TYPES],
};

export type ChatPick = { attachment: ChatAttachment | null; error: string | null };

/** `attachment` and `error` are both null when the user just closed the picker. */
export async function pickChatAttachment(): Promise<ChatPick> {
  try {
    const result = await DocumentPicker.getDocumentAsync({ type: [...POLICY.mimeTypes], copyToCacheDirectory: true, multiple: false });
    const asset = result.canceled ? undefined : result.assets?.[0];
    if (!asset) return { attachment: null, error: null };

    const file = { name: asset.name, sizeBytes: asset.size ?? 0 };
    const ext = fileExtension(file.name);

    if (ATTACHMENT_EXTENSIONS[ext] === "image") {
      const png = ext === "png"; // kept as PNG: screenshots stay sharp and transparency survives
      let image = await ImageManipulator.manipulate(asset.uri).renderAsync();
      if (Math.max(image.width, image.height) > IMAGE_PX) {
        const size = image.width >= image.height ? { width: IMAGE_PX } : { height: IMAGE_PX };
        image = await ImageManipulator.manipulate(asset.uri).resize(size).renderAsync();
      }
      const saved = await image.saveAsync({ format: png ? SaveFormat.PNG : SaveFormat.JPEG, compress: 0.8 });
      return {
        attachment: {
          ...toAttachment(file, "image", newId("file")),
          sizeLabel: "Image",
          uri: saved.uri,
          mimeType: png ? "image/png" : "image/jpeg",
        },
        error: null,
      };
    }

    const { error, kind } = validateFile(file, POLICY);
    if (error || !kind) return { attachment: null, error: error ?? POLICY.rejectMessage };
    return {
      attachment: { ...toAttachment(file, kind, newId("file")), uri: asset.uri, mimeType: "application/pdf" },
      error: null,
    };
  } catch {
    // Never surface the native message: it can contain a device file path.
    return { attachment: null, error: "Could not use that file. Please try another one." };
  }
}
