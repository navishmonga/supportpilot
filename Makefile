.PHONY: help up down build seed eval test clean run-backend run-frontend

help:
	@echo "SupportPilot CLI Commands:"
	@echo "  make up           - Start all services with Docker Compose"
	@echo "  make down         - Stop Docker Compose services"
	@echo "  make build        - Rebuild container images"
	@echo "  make seed         - Seed MongoDB Atlas with initial data, users, KB & tickets"
	@echo "  make eval         - Run classification evaluation against golden dataset"
	@echo "  make test         - Run full automated backend pytest suite"
	@echo "  make run-backend  - Run FastAPI backend locally with uvicorn"
	@echo "  make run-frontend - Run Vite React frontend locally"

up:
	docker compose up -d

down:
	docker compose down

build:
	docker compose build

seed:
	python backend/scripts/seed.py

eval:
	python backend/scripts/eval_classification.py

test:
	pytest backend/tests -v

run-backend:
	cd backend && python -m uvicorn app.main:app --reload --port 8000

run-frontend:
	cd frontend && npm run dev
