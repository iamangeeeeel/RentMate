# RentMate

## Run with Docker

Build the image from the project root:

```sh
docker build -t rentmate .
```

Start the app and publish its port:

```sh
docker run --rm -p 5173:5173 rentmate
```

Open [http://localhost:5173](http://localhost:5173). To use a different container port, set `PORT` and publish that same port, for example `docker run --rm -e PORT=8080 -p 8080:8080 rentmate`.
