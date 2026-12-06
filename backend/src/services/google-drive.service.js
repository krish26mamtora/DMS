import { google } from "googleapis";
import { Readable } from "node:stream";

export class GoogleDriveConfigurationError extends Error {}

const getFolderId = (folderUrl) => {
  if (!folderUrl) {
    throw new GoogleDriveConfigurationError(
      "GOOGLE_DRIVE_FOLDER_URL is not configured"
    );
  }

  try {
    const url = new URL(folderUrl);
    const folderId = url.pathname.match(/\/folders\/([A-Za-z0-9_-]+)/)?.[1];

    if (
      url.protocol === "https:" &&
      url.hostname === "drive.google.com" &&
      folderId
    ) {
      return folderId;
    }
  } catch {
    if (/^[A-Za-z0-9_-]+$/.test(folderUrl)) {
      return folderUrl;
    }
  }

  throw new GoogleDriveConfigurationError(
    "GOOGLE_DRIVE_FOLDER_URL must be a Google Drive folder URL or folder ID"
  );
};

const getDriveClient = () => {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN } =
    process.env;

  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REFRESH_TOKEN) {
    throw new GoogleDriveConfigurationError(
      "Google Drive OAuth credentials are not configured"
    );
  }

  const auth = new google.auth.OAuth2(
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET
  );
  auth.setCredentials({ refresh_token: GOOGLE_REFRESH_TOKEN });

  return google.drive({ version: "v3", auth });
};

export const uploadToGoogleDrive = async ({
  buffer,
  fileName,
  mimeType,
}) => {
  const folderId = getFolderId(process.env.GOOGLE_DRIVE_FOLDER_URL);
  const drive = getDriveClient();
  const result = await drive.files.create({
    requestBody: {
      name: fileName,
      parents: [folderId],
    },
    media: {
      mimeType,
      body: Readable.from([buffer]),
    },
    fields: "id",
  });

  if (!result.data.id) {
    throw new Error("Google Drive did not return an uploaded file ID");
  }

  return {
    id: result.data.id,
    folderId,
  };
};

export const deleteFromGoogleDrive = async (fileId) => {
  const drive = getDriveClient();
  await drive.files.delete({ fileId });
};

export const downloadFromGoogleDrive = async (fileId) => {
  const drive = getDriveClient();
  return drive.files.get(
    { fileId, alt: "media" },
    { responseType: "stream" }
  );
};
