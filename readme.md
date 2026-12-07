# Document Management System

A centralized document management system built with **Angular, Node.js, Express, MySQL, and Prisma ORM**. The application is designed to help users securely upload, organize, search, access, and share documents through a simple web interface.

An important part of the architecture is centralized cloud storage: **all user-uploaded documents are stored behind the scenes in a single Google Drive account and designated folder.** Users interact only with the application and do not need to know about or connect to Google Drive.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Google Drive Storage Architecture](#google-drive-storage-architecture)
- [User Roles and Permissions](#user-roles-and-permissions)
- [Database Design](#database-design)
- [API Documentation](#api-documentation)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Security](#security)
- [Development Status](#development-status)
- [Future Enhancements](#future-enhancements)

---

## Project Overview

The Document Management System (DMS) provides a centralized platform for managing business documents.

Users can access documents according to their permissions, while administrators manage the application's categories and administrative functionality.

The system follows a backend-driven architecture where authentication, authorization, document metadata, and access permissions are managed by the Node.js API.

Actual document files are intended to reside in one centralized Google Drive folder, while MySQL stores the associated metadata and references.

### Main Objectives

- Provide secure user authentication.
- Organize documents using predefined categories.
- Support document uploading, downloading, searching, and management.
- Allow users to share individual documents with other registered users through email addresses.
- Provide administrator-level control over categories and system resources.
- Keep actual file storage centralized and transparent to application users.

---

## Key Features

### Authentication and Authorization

- User registration using email and password.
- User login using email and password.
- JWT-based authentication.
- Password hashing using bcrypt.
- Role-based access control.
- Account status validation.

### Category Management

Administrators can manage document categories through CRUD operations.

- Create categories.
- View all categories.
- View individual category details.
- Update category information.
- Delete categories when no documents are associated with them.
- View the number of documents assigned to each category.

Default categories:

- Contracts
- Invoices
- Reports
- HR
- Other

### Document Management

Planned document functionality:

- Upload supported document formats.
- Store document metadata in MySQL.
- Store actual files in the centralized Google Drive folder.
- View document details.
- Search documents.
- Filter documents by category.
- Sort documents by upload date.
- Download documents.
- Delete documents.

Supported file formats:

- PDF
- DOC
- DOCX
- XLS
- XLSX
- PNG
- JPG / JPEG

### Document Sharing

Planned sharing functionality:

- Share individual documents using registered users' email addresses.
- Assign `VIEW` or `DOWNLOAD` permissions.
- Revoke existing sharing permissions.
- Ensure users can access only documents they own or have been explicitly granted access to.

### Dashboard

Planned dashboard functionality:

- Total document count.
- Documents uploaded during the current month.
- Document count by category.
- Recent document uploads.

---

## Technology Stack

| Layer              | Technology           |
| ------------------ | -------------------- |
| Frontend           | Angular              |
| Backend            | Node.js              |
| API Framework      | Express.js           |
| Database           | MySQL                |
| ORM                | Prisma ORM           |
| Authentication     | JSON Web Token (JWT) |
| Password Hashing   | bcryptjs             |
| Request Validation | Zod                  |
| Cloud File Storage | Google Drive         |
| API Testing        | Postman              |
| Version Control    | Git                  |

---

## System Architecture

The application follows a client-server architecture.

```text
                 Angular Frontend
                        |
                        |
                   REST APIs
                        |
                        v
                Node.js + Express
                        |
             Authentication Middleware
                        |
             Authorization Middleware
                        |
              Business Logic Layer
                   /        \
                  /          \
                 v            v
             MySQL        Google Drive
           (Prisma ORM)   (Centralized
                           File Storage)
```

### Responsibilities

**Angular Frontend**

- User interface and navigation.
- Login and registration.
- Category management.
- Document management interface.
- Communicating with backend APIs.

**Node.js and Express Backend**

- REST API implementation.
- Authentication and authorization.
- Request validation.
- Business logic.
- Document access control.
- Google Drive integration.

**MySQL Database**

- User information.
- Category information.
- Document metadata.
- Document ownership.
- Document-sharing permissions.

**Google Drive**

- Stores actual uploaded document files in one centralized location.
- Provides cloud-based file storage.
- Remains hidden from application users.

---

## Google Drive Storage Architecture

The application uses a centralized Google Drive storage approach.

All users upload documents through the application. The backend handles communication with Google Drive, and the actual files are stored in a single designated Google Drive folder.

Users do not need:

- A personal Google Drive account.
- Google Drive authentication.
- Direct access to the storage folder.
- Knowledge of the underlying storage implementation.

### Upload Flow

1. A user selects a document in the Angular application.
2. Angular sends the document to the backend API.
3. The backend validates the file and the user's permissions.
4. The backend uploads the file to the centralized Google Drive folder.
5. Google Drive provides a unique file identifier.
6. The backend stores the file identifier and document metadata in MySQL.
7. The application displays the document information to the user.

### Storage Separation

| Google Drive           | MySQL                        |
| ---------------------- | ---------------------------- |
| Actual document file   | Document name                |
| Stored file name       | Original file name           |
| File content           | MIME type                    |
| Google Drive file ID   | File size                    |
| Google Drive folder ID | Category ID                  |
|                        | Owner ID                     |
|                        | Sharing permissions          |
|                        | Upload and update timestamps |

Google Drive file IDs are used by the backend to retrieve the corresponding files. The application should not expose direct public Google Drive links.

---

## User Roles and Permissions

The system supports two user roles.

### ADMIN

Administrators have system-wide administrative access.

- Access all documents.
- Manage categories.
- Manage administrative resources.
- Access documents regardless of ownership or sharing records.

### USER

Regular users have restricted access.

- Register and log in.
- View available categories.
- Upload and manage their own documents.
- Access documents explicitly shared with them.
- Share their own documents with registered users.
- Access documents according to their assigned permissions.

### Document Access Rules

| Action                             | Owner | Shared User  | Admin |
| ---------------------------------- | ----- | ------------ | ----- |
| View document                      | Yes   | If permitted | Yes   |
| Download document                  | Yes   | If permitted | Yes   |
| Delete document                    | Yes   | No           | Yes   |
| Manage sharing                     | Yes   | No           | Yes   |
| Access unrelated private documents | No    | No           | Yes   |

Documents are private by default. A document becomes accessible to another user only when an explicit sharing permission is created.

---

## Database Design

The application uses MySQL with Prisma ORM for database management and migrations.

The database consists of four primary models.

### 1. User

Stores application user information.

| Field        | Description                |
| ------------ | -------------------------- |
| id           | Unique user identifier     |
| name         | Optional display name      |
| email        | Unique email address       |
| passwordHash | Hashed password            |
| role         | ADMIN or USER              |
| status       | ACTIVE or INACTIVE         |
| createdAt    | Account creation timestamp |
| updatedAt    | Last update timestamp      |

### 2. Category

Stores document categories.

| Field       | Description                            |
| ----------- | -------------------------------------- |
| id          | Unique category identifier             |
| name        | Unique category name                   |
| description | Category description                   |
| createdById | Administrator who created the category |
| createdAt   | Creation timestamp                     |
| updatedAt   | Last update timestamp                  |

### 3. Document

Stores document metadata and Google Drive storage references.

| Field            | Description                              |
| ---------------- | ---------------------------------------- |
| id               | Unique document identifier               |
| name             | Document display name                    |
| description      | Document description                     |
| originalFileName | Original uploaded filename               |
| mimeType         | File MIME type                           |
| fileSize         | File size                                |
| fileHash         | Optional SHA-256 hash                    |
| storageProvider  | Storage provider, currently GOOGLE_DRIVE |
| storageFileId    | Unique Google Drive file identifier      |
| storageFolderId  | Google Drive folder identifier           |
| storageFileName  | Stored filename                          |
| categoryId       | Associated category                      |
| uploadedById     | Document owner                           |
| createdAt        | Upload timestamp                         |
| updatedAt        | Last update timestamp                    |

### 4. DocumentShare

Manages individual document-sharing permissions.

| Field            | Description                      |
| ---------------- | -------------------------------- |
| id               | Unique sharing record identifier |
| documentId       | Associated document              |
| sharedWithUserId | User receiving access            |
| sharedById       | User who shared the document     |
| permission       | VIEW or DOWNLOAD                 |
| createdAt        | Sharing timestamp                |

### Database Relationships

- One user can upload multiple documents.
- One category can contain multiple documents.
- One document belongs to one category.
- One document can have multiple sharing records.
- One user can receive access to multiple shared documents.
- One user can share multiple documents.

A unique constraint on `(documentId, sharedWithUserId)` prevents duplicate sharing records for the same user and document.

---

## API Documentation

Base URL:

```text
http://localhost:5001/api
```

### Authentication APIs

| Method | Endpoint         | Access        | Description                  |
| ------ | ---------------- | ------------- | ---------------------------- |
| POST   | `/auth/register` | Public        | Register a new user          |
| POST   | `/auth/login`    | Public        | Authenticate a user          |
| GET    | `/auth/me`       | Authenticated | Get current user information |

Registration and login use email and password. New accounts are assigned the `USER` role by the backend.

### Category APIs

| Method | Endpoint          | Access      | Description             |
| ------ | ----------------- | ----------- | ----------------------- |
| POST   | `/categories`     | ADMIN       | Create a category       |
| GET    | `/categories`     | ADMIN, USER | Retrieve all categories |
| GET    | `/categories/:id` | ADMIN, USER | Retrieve a category     |
| PUT    | `/categories/:id` | ADMIN       | Update a category       |
| DELETE | `/categories/:id` | ADMIN       | Delete a category       |

All category endpoints require a valid JWT.

Protected API requests must include:

```http
Authorization: Bearer <JWT_TOKEN>
```

### Document APIs

| Method | Endpoint                  | Description                   |
| ------ | ------------------------- | ----------------------------- |
| POST   | `/documents`              | Upload a document (available) |
| GET    | `/documents`              | Retrieve accessible documents |
| GET    | `/documents/:id`          | Retrieve document details     |
| GET    | `/documents/:id/download` | Download a document           |
| PUT    | `/documents/:id`          | Update document metadata      |
| DELETE | `/documents/:id`          | Delete a document             |

#### Upload a document

`POST /documents` requires a JWT and a `multipart/form-data` request with:

| Field         | Required | Description                                      |
| ------------- | -------- | ------------------------------------------------ |
| `file`        | Yes      | One supported document, up to 20 MB              |
| `categoryId`  | Yes      | ID of an existing category                       |
| `name`        | No       | Display name; defaults to the uploaded filename  |
| `description` | No       | Optional description                             |

Supported file types are PDF, DOC, DOCX, XLS, XLSX, PNG, JPG, and JPEG.
The backend uploads the file to the configured private Drive folder and then
saves its metadata and Drive file ID in MySQL.

Example:

```bash
curl -X POST http://localhost:5001/api/documents \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "file=@/path/to/document.pdf" \
  -F "categoryId=1" \
  -F "name=Quarterly report" \
  -F "description=Q4 report"
```

The upload endpoint is implemented. Listing, details, download, metadata
update, and delete endpoints remain planned.

### Planned Document Sharing APIs

| Method | Endpoint                       | Description                   |
| ------ | ------------------------------ | ----------------------------- |
| POST   | `/documents/:id/share`         | Share a document by email     |
| GET    | `/documents/:id/shares`        | View document sharing records |
| DELETE | `/documents/:id/share/:userId` | Revoke document access        |

The exact API contracts may be refined during implementation.

---

## Project Structure

The repository is organized into separate frontend and backend applications.

```text
SpreadMe-Document-Management/
│
├── frontend/
│   └── src/
│       └── app/
│           ├── core/
│           │   ├── guards/
│           │   ├── interceptors/
│           │   └── services/
│           │
│           ├── shared/
│           │   ├── components/
│           │   ├── directives/
│           │   └── pipes/
│           │
│           └── features/
│               ├── auth/
│               ├── dashboard/
│               ├── documents/
│               ├── categories/
│               └── sharing/
│
├── backend/
│   ├── prisma/
│   │   ├── migrations/
│   │   └── schema.prisma
│   │
│   ├── src/
│   │   ├── config/
│   │   │   └── database.js
│   │   │
│   │   ├── controllers/
│   │   │   ├── auth.controller.js
│   │   │   └── category.controller.js
│   │   │
│   │   ├── middleware/
│   │   │   ├── auth.middleware.js
│   │   │   ├── role.middleware.js
│   │   │   └── error.middleware.js
│   │   │
│   │   ├── routes/
│   │   │   ├── auth.routes.js
│   │   │   └── category.routes.js
│   │   │
│   │   ├── validators/
│   │   │   ├── auth.validator.js
│   │   │   └── category.validator.js
│   │   │
│   │   └── app.js
│   │
│   ├── server.js
│   ├── package.json
│   └── .env.example
│
├── README.md
└── .gitignore
```

---

## Getting Started

### Prerequisites

Install the following before running the project:

- Node.js and npm
- Angular CLI
- MySQL Server
- Git

Google OAuth credentials and access to the designated Drive folder are required for document uploads.

### 1. Clone the Repository

```bash
git clone <repository-url>
cd SpreadMe-Document-Management
```

### 2. Backend Setup

Navigate to the backend directory:

```bash
cd backend
```

Install dependencies:

```bash
npm install
```

Configure the environment variables in a `.env` file.

### 3. Database Setup

Create the MySQL database:

```sql
CREATE DATABASE spreadme_dms
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;
```

Run Prisma migrations:

```bash
npx prisma migrate dev
```

Generate the Prisma Client:

```bash
npx prisma generate
```

### 4. Start the Backend

```bash
npm run dev
```

The backend runs at:

```text
http://localhost:5001
```

Health check:

```text
GET http://localhost:5001/api/health
```

### 5. Frontend Setup

Open another terminal:

```bash
cd frontend
npm install
```

Start Angular:

```bash
ng serve
```

The frontend runs at:

```text
http://localhost:4200
```

---

## Environment Variables

Create a `.env` file inside the backend directory.

See [`backend/.env.example`](./backend/.env.example) for the full list of
variables. Copy it to `backend/.env` and set your local values.

**Important:** Never commit `.env` files, Google service-account credentials, or other secrets to version control.

For document uploads, create Google OAuth credentials and a refresh token for
the Google account that owns (or can edit) the destination folder. Enable the
Google Drive API for that Google Cloud project, then set
`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REFRESH_TOKEN`.
`GOOGLE_DRIVE_FOLDER_URL` accepts the folder's standard Google Drive URL or
just its folder ID. The refresh token must have the
`https://www.googleapis.com/auth/drive` scope so the API can write into an
existing folder. Keep the refresh token private. OAuth apps left in Google's
testing mode may have refresh tokens that expire after 7 days.

---

## Security

Security is an important part of the application.

The backend is responsible for enforcing access permissions rather than relying on frontend restrictions.

Current authentication security:

- Passwords are hashed using bcryptjs.
- JWTs are used for authentication.
- Protected endpoints require valid authentication tokens.
- User roles are checked on restricted endpoints.
- Registration cannot assign administrator privileges.
- Request bodies are validated using Zod.
- Authentication attempts are rate-limited.

Document upload security:

- Restrict uploads to the documented file types and 20 MB.
- Generate unique storage filenames and keep Google Drive files private.
- Never expose Google Drive credentials or public file links.

Planned document security:

- Verify document ownership and sharing permissions before accessing files.
- Restrict document deletion and sharing management to authorized users.
- Keep actual document content out of the MySQL database.

---

## Development Status

The project is being developed incrementally.

| Module                              | Status                      |
| ----------------------------------- | --------------------------- |
| Project structure setup             | Completed                   |
| MySQL database setup                | Completed                   |
| Prisma ORM configuration            | Completed                   |
| Database schema and migrations      | Completed                   |
| JWT authentication                  | Completed                   |
| User registration and login         | Completed                   |
| Role-based authorization middleware | Completed                   |
| Category CRUD APIs                  | Completed                   |
| Google Drive document upload API    | Implemented; OAuth setup required |
| Document download and other APIs    | Planned                     |
| Document search and filtering       | Planned                     |
| Document sharing APIs               | Planned                     |
| Dashboard APIs                      | Planned                     |
| Angular authentication integration  | Planned                     |
| Angular category name management (admin create/update) | Completed                   |
| Complete frontend integration       | Planned                     |
| Testing and final documentation     | In progress                 |

---

## Future Enhancements

Potential improvements include:

- Document version management.
- Document activity and audit logs.
- Advanced document search.
- Bulk document uploads.
- Pagination and filtering.
- Document previews.
- User management for administrators.
- Dashboard analytics.
- Automated file cleanup when documents are deleted.
- More granular sharing permissions.

---

## License

This project is developed as part of a software development assignment. Licensing and redistribution terms can be added as required.

---

**Document Management System**  
_Secure. Organized. Centralized._
