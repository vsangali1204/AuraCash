import json

import pytest
from django.test import Client


@pytest.fixture
def gql(db):
    """Executa uma operação GraphQL e devolve o JSON da resposta."""
    client = Client()

    def _run(query: str, variables: dict | None = None, token: str | None = None):
        headers = {"HTTP_AUTHORIZATION": f"Bearer {token}"} if token else {}
        resp = client.post(
            "/graphql/",
            data=json.dumps({"query": query, "variables": variables or {}}),
            content_type="application/json",
            **headers,
        )
        return resp.json()

    return _run


REGISTER = """
mutation($input: RegisterInput!) {
  register(input: $input) { accessToken refreshToken user { id email name } }
}
"""


@pytest.fixture
def auth_token(gql):
    data = gql(REGISTER, {"input": {"name": "Teste", "email": "teste@example.com", "password": "senha-forte-123"}})
    return data["data"]["register"]["accessToken"]
