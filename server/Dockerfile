FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 5000
CMD ["sh", "-c", "npm run db:generate  && npm run dev"]
# CMD ["sh", "-c", "npm run db:generate && npm run db:deploy && npm run db:seed && npm run dev"]
