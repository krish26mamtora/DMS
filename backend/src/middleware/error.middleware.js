import multer from "multer";

export const notFound = (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
};

export const errorHandler = (error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    const message =
      error.code === "LIMIT_FILE_SIZE"
        ? "File exceeds the 20 MB upload limit"
        : "Invalid multipart upload";

    return res.status(status).json({
      success: false,
      message,
    });
  }

  console.error(error);

  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};
