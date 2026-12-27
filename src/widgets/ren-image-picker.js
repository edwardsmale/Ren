/**
 * Creates a picker of the images of one kind on the server, with a button for uploading another.
 *
 * Options: { imageUrl, listEndpoint, uploadEndpoint, getSource, showWholeImages, onChange }.  The
 * endpoints are the names of those that list the images and upload one, getSource gets the address
 * an image's URL is shown from, and showWholeImages fits each image in its tile rather than filling
 * it.  onChange is given the URL of the image picked, or null for none.
 *
 * Returns the element, and showImage, which shows an image picked elsewhere.
 */
Ren.CreateImagePicker = (options) => {

    const { listEndpoint, uploadEndpoint, getSource, onChange } = options;

    const element = Ren.HtmlTemplateFunctions.reifyHtmlTemplate("ImagePicker", {});

    const imagesElement = element.querySelector(".js-ren-image-picker-images");
    const messageElement = element.querySelector(".js-ren-image-picker-message");
    const uploadButton = element.querySelector(".js-ren-image-picker-upload");
    const fileInput = element.querySelector(".js-ren-image-picker-file");

    // { imageUrl, name, tile }
    const tiles = [];

    let selectedImageUrl = options.imageUrl || null;

    const showMessage = (message) => { messageElement.textContent = message; };

    const showImage = (imageUrl) => {

        selectedImageUrl = imageUrl || null;

        for (let index = 0; index < tiles.length; index++) {

            const { imageUrl, name } = tiles[index];

            // Some settings hold just an image's name, which the host's imageUrl() maps.
            const isSelected = imageUrl === selectedImageUrl ||
                (!!imageUrl && selectedImageUrl?.replace(/^\//, "") === name);

            tiles[index].tile.setAttribute("aria-pressed", String(isSelected));
        }
    };

    const addTile = (imageUrl, name) => {

        const tile = Ren.HtmlTemplateFunctions.reifyHtmlTemplate("ImagePickerTile", {
            name,
            source: imageUrl ? getSource(imageUrl) : null
        });

        tile.addEventListener("click", () => {

            showImage(imageUrl);
            onChange(imageUrl);
        });

        tiles.push({ imageUrl, name, tile });
        imagesElement.append(tile);

        return tile;
    };

    const loadImages = () => Ren.FetchUtils.fetch(Ren.Endpoints.getUrl(listEndpoint))
        .then(response => response.ok
            ? response.json()
            : Promise.reject(new Error("Status " + response.status)))
        .then(images => {

            for (let index = 0; index < images.length; index++) {

                addTile(images[index].url, images[index].name);
            }

            showImage(selectedImageUrl);
        })
        .catch(error => {

            console.warn("[ImagePicker] Couldn't list the images", error);
            showMessage("Couldn't list the images.");
        });

    const uploadImage = (file) => {

        const formData = new FormData();

        formData.append("file", file);
        uploadButton.disabled = true;
        showMessage("Uploading...");

        return Ren.FetchUtils.fetch(Ren.Endpoints.getUrl(uploadEndpoint), {
            method: "POST",
            body: formData
        })
            .then(response => response.ok
                ? response.json()
                : Promise.reject(new Error("Status " + response.status)))
            .then(image => {

                const tile = addTile(image.url, image.name);

                showMessage("");
                showImage(image.url);
                tile.scrollIntoView({ block: "nearest" });
                onChange(image.url);
            })
            .catch(error => {

                console.warn("[ImagePicker] Couldn't upload the image", error);
                showMessage("Couldn't upload that.  It must be a JPEG, PNG, GIF or WebP image.");
            })
            .finally(() => {

                uploadButton.disabled = false;

                // So that choosing the same file again still fires a change event.
                fileInput.value = "";
            });
    };

    uploadButton.hidden = !Ren.Endpoints.has(uploadEndpoint);
    uploadButton.addEventListener("click", () => fileInput.click());

    fileInput.addEventListener("change", () => {

        if (fileInput.files.length) uploadImage(fileInput.files[0]);
    });

    imagesElement.classList.toggle(
        "ren-image-picker__images--whole",
        !!options.showWholeImages
    );

    addTile(null, "None");
    showImage(selectedImageUrl);
    loadImages();

    return {
        element,
        showImage
    };
};
