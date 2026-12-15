// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes } from 'node:crypto';
import type { StackTemplate } from '@servix/types';

const secret = () => randomBytes(18).toString('base64url');

export interface RenderedStack {
  compose: string;
  /** Extra files written next to compose.yml (relative path → content). */
  files: Record<string, string>;
  /** Shown once after deploy (generated passwords, URLs). */
  notes: string[];
}

interface Template extends StackTemplate {
  render: (name: string, basePort: number) => RenderedStack;
}

/** Real, runnable stacks. Ports start at a base the caller checks for conflicts. */
export const TEMPLATES: Template[] = [
  {
    key: 'mern',
    name: 'MERN Stack',
    description: 'MongoDB, Express-style Node API, Mongo Express admin',
    services: ['mongo', 'api', 'mongo-express'],
    portCount: 2,
    render: (name, p) => {
      const mongoPass = secret();
      const uiPass = secret();
      return {
        compose: `name: ${name}
services:
  mongo:
    image: mongo:7
    restart: unless-stopped
    environment:
      MONGO_INITDB_ROOT_USERNAME: root
      MONGO_INITDB_ROOT_PASSWORD: \${MONGO_PASSWORD}
    volumes: [mongo_data:/data/db]
  api:
    image: node:20-alpine
    restart: unless-stopped
    working_dir: /app
    command: node server.js
    environment:
      MONGO_URL: mongodb://root:\${MONGO_PASSWORD}@mongo:27017
    volumes: [./app:/app]
    ports: ["${p}:3000"]
    depends_on: [mongo]
  mongo-express:
    image: mongo-express:1
    restart: unless-stopped
    environment:
      ME_CONFIG_MONGODB_URL: mongodb://root:\${MONGO_PASSWORD}@mongo:27017
      ME_CONFIG_BASICAUTH_USERNAME: admin
      ME_CONFIG_BASICAUTH_PASSWORD: \${UI_PASSWORD}
    ports: ["${p + 1}:8081"]
    depends_on: [mongo]
volumes:
  mongo_data:
`,
        files: {
          '.env': `MONGO_PASSWORD=${mongoPass}\nUI_PASSWORD=${uiPass}\n`,
          'app/server.js': `// Starter API — replace with your Express app (npm i express mongodb).\nconst http = require('node:http');\nhttp.createServer((req, res) => {\n  res.setHeader('content-type', 'application/json');\n  res.end(JSON.stringify({ ok: true, stack: '${name}', mongo: process.env.MONGO_URL ? 'configured' : 'missing' }));\n}).listen(3000, () => console.log('API on :3000'));\n`,
        },
        notes: [`API: http://<server>:${p}`, `Mongo Express: http://<server>:${p + 1} (admin / ${uiPass})`, `MongoDB root password: ${mongoPass}`],
      };
    },
  },
  {
    key: 'lamp',
    name: 'LAMP Stack',
    description: 'Linux, Apache + PHP 8.3, MySQL 8.4, phpMyAdmin',
    services: ['web', 'mysql', 'phpmyadmin'],
    portCount: 2,
    render: (name, p) => {
      const rootPass = secret();
      return {
        compose: `name: ${name}
services:
  web:
    image: php:8.3-apache
    restart: unless-stopped
    volumes: [./www:/var/www/html]
    ports: ["${p}:80"]
    depends_on: [mysql]
  mysql:
    image: mysql:8.4
    restart: unless-stopped
    environment:
      MYSQL_ROOT_PASSWORD: \${MYSQL_ROOT_PASSWORD}
      MYSQL_DATABASE: app
    volumes: [mysql_data:/var/lib/mysql]
  phpmyadmin:
    image: phpmyadmin:5
    restart: unless-stopped
    environment:
      PMA_HOST: mysql
    ports: ["${p + 1}:80"]
    depends_on: [mysql]
volumes:
  mysql_data:
`,
        files: { '.env': `MYSQL_ROOT_PASSWORD=${rootPass}\n`, 'www/index.php': `<?php\necho '<h1>${name} is running</h1>';\nphpinfo();\n` },
        notes: [`Website: http://<server>:${p}`, `phpMyAdmin: http://<server>:${p + 1} (root / ${rootPass})`],
      };
    },
  },
  {
    key: 'monitoring',
    name: 'Monitoring Stack',
    description: 'Prometheus, Grafana, Loki',
    services: ['prometheus', 'grafana', 'loki'],
    portCount: 3,
    render: (name, p) => {
      const pass = secret();
      return {
        compose: `name: ${name}
services:
  prometheus:
    image: prom/prometheus:latest
    restart: unless-stopped
    volumes: [prometheus_data:/prometheus]
    ports: ["${p}:9090"]
  grafana:
    image: grafana/grafana:latest
    restart: unless-stopped
    environment:
      GF_SECURITY_ADMIN_PASSWORD: \${GRAFANA_PASSWORD}
    volumes: [grafana_data:/var/lib/grafana]
    ports: ["${p + 1}:3000"]
  loki:
    image: grafana/loki:latest
    restart: unless-stopped
    ports: ["${p + 2}:3100"]
volumes:
  prometheus_data:
  grafana_data:
`,
        files: { '.env': `GRAFANA_PASSWORD=${pass}\n` },
        notes: [`Prometheus: http://<server>:${p}`, `Grafana: http://<server>:${p + 1} (admin / ${pass})`, `Loki: http://<server>:${p + 2}`],
      };
    },
  },
];

export const templateList = (): StackTemplate[] => TEMPLATES.map(({ render: _r, ...t }) => t);
