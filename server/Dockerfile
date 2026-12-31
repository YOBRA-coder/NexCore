FROM node:24-alpine

WORKDIR /app

# Needed if your SQLite package (like better-sqlite3) compiles native binaries
RUN apk add --no-cache python3 make g++

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

EXPOSE 4000
CMD ["npm", "start"]
