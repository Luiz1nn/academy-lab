# academy-lab

Exercícios em TypeScript dos cursos da [Anthropic Academy](https://anthropic.skilljar.com/), feitos em público enquanto estudo.

## Cursos

| # | Curso | Pasta | Status |
|---|-------|-------|--------|
| 1 | Claude Code in Action | `01-claude-code-in-action/` | em andamento |

As notas de cada curso ficam em [`NOTAS.md`](NOTAS.md).

## Segurança

Este repo é público, então nenhum segredo entra no Git:

- Variáveis locais ficam em `.env` (ignorado). Só o `.env.example` é versionado.
- IDs de conta e projeto de AWS e GCP entram como variáveis (`*.tfvars` é ignorado). O state do Terraform fica em backend remoto.
- Um hook [pre-commit](https://pre-commit.com/) roda o [gitleaks](https://github.com/gitleaks/gitleaks) antes de cada commit, e o CI roda de novo em cada push.
- O GitHub secret scanning com push protection fica ligado.

Para preparar o ambiente:

```bash
pipx install pre-commit   # ou: brew install pre-commit
pre-commit install
cp .env.example .env      # preencha localmente
```

Se uma chave vazar, revogue na hora. Reescrever o histórico não basta, porque a chave já ficou pública.
