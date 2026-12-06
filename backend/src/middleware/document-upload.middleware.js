import multer from "multer";
import path from "node:path";

const allowedTypes = new Map([
  [".pdf", "application/pdf"],
  [".doc", "application/msword"],
  [
    ".docx",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
  [".xls", "application/vnd.ms-excel"],
  [
    ".xlsx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
]);

export const MAX_DOCUMENT_SIZE_BYTES = 20 * 1024 * 1024;
export const SUPPORTED_DOCUMENT_TYPES = Object.freeze(
  [...allowedTypes.entries()].map(([extension, mimeType]) =>
    Object.freeze({ extension, mimeType })
  )
);

const isOleFile = (buffer) =>
  buffer.subarray(0, 8).equals(Buffer.from("d0cf11e0a1b11ae1", "hex"));

export const hasAllowedFileSignature = (file) => {
  const extension = path.extname(file.originalname).toLowerCase();
  const buffer = file.buffer;

  if (extension === ".pdf") {
    return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  }

  if (extension === ".png") {
    return buffer
      .subarray(0, 8)
      .equals(Buffer.from("89504e470d0a1a0a", "hex"));
  }

  if (extension === ".jpg" || extension === ".jpeg") {
    return buffer.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"));
  }

  if (extension === ".doc" || extension === ".xls") {
    return isOleFile(buffer);
  }

  if (extension === ".docx") {
    return (
      buffer.subarray(0, 4).equals(Buffer.from("504b0304", "hex")) &&
      buffer.includes(Buffer.from("word/document.xml"))
    );
  }

  if (extension === ".xlsx") {
    return (
      buffer.subarray(0, 4).equals(Buffer.from("504b0304", "hex")) &&
      buffer.includes(Buffer.from("xl/workbook.xml"))
    );
  }

  return false;
};

export const uploadDocumentFile = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DOCUMENT_SIZE_BYTES,
    files: 1,
    fields: 3,
    fieldSize: 10 * 1024,
  },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const expectedMimeType = allowedTypes.get(extension);

    if (expectedMimeType !== file.mimetype) {
      return callback(null, false);
    }

    callback(null, true);
  },
});
