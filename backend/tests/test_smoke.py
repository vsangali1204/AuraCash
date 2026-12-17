"""Testes de fumaça: saúde da API, autenticação e dashboard."""
from datetime import date

LOGIN = """
mutation($input: LoginInput!) { login(input: $input) { accessToken user { email } } }
"""
ME = "query { me { email name } }"
DASHBOARD = """
query($year: Int!, $month: Int!) {
  dashboardSummary(year: $year, month: $month) { totalBalance monthIncome monthExpense projectedBalance }
}
"""


def test_health(client):
    resp = client.get("/health/")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_register_login_and_me(gql, auth_token):
    data = gql(LOGIN, {"input": {"email": "teste@example.com", "password": "senha-forte-123"}})
    assert "errors" not in data, data
    token = data["data"]["login"]["accessToken"]
    me = gql(ME, token=token)
    assert me["data"]["me"]["email"] == "teste@example.com"


def test_login_wrong_password_returns_error(gql, auth_token):
    data = gql(LOGIN, {"input": {"email": "teste@example.com", "password": "errada"}})
    assert data.get("errors")


def test_me_requires_auth(gql):
    data = gql(ME)
    assert data.get("errors")


def test_dashboard_summary_empty_user(gql, auth_token):
    today = date.today()
    data = gql(DASHBOARD, {"year": today.year, "month": today.month}, token=auth_token)
    assert "errors" not in data, data
    summary = data["data"]["dashboardSummary"]
    assert summary["totalBalance"] == 0
    assert summary["monthExpense"] == 0
