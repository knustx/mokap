import uvicorn

from mokap import create_app


def main() -> None:
    """Create the FastAPI app and start the uvicorn server.

    All application logic (model loading, routes, state management, etc.)
    now lives in the mokap library package.
    """

    app = create_app()
    uvicorn.run(app, host="0.0.0.0", port=8000)


if __name__ == "__main__":
    main()
