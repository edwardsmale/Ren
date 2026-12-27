/**
 * Creates a small non-modal popup window for a link tile's image, which offers the images on the
 * server and uploads others, or takes an address.  Each takes effect as it is chosen.  The OK
 * button only closes the window, as do its title bar, Enter and Escape.
 *
 * onChange is given the URL of the image, or null for none.
 */
Ren.CreateTileImagePopupWindow = (title, initialImageUrl, onChange, centredOnPoint) => {

    let imageUrl = initialImageUrl || null;

    const setImageUrl = (value) => {

        if (value === imageUrl) return;

        imageUrl = value;
        onChange(imageUrl);
    };

    const renderContent = (contentContainer, popup) => {

        const content = Ren.HtmlTemplateFunctions.reifyHtmlTemplate("TileImagePopup", {});
        const addressInput = content.querySelector(".js-ren-tile-image-popup-address");

        const imagePicker = Ren.CreateImagePicker({
            imageUrl,
            listEndpoint: "tileImages",
            uploadEndpoint: "uploadTileImage",
            getSource: Ren.HostUrls.imageUrl,
            showWholeImages: true,
            onChange: (value) => {

                addressInput.value = value || "";
                setImageUrl(value);
            }
        });

        const applyAddress = () => {

            setImageUrl(addressInput.value.trim() || null);
            imagePicker.showImage(imageUrl);
        };

        // Once it has all been typed, rather than trying to load each part of it.
        addressInput.addEventListener("change", applyAddress);

        content.querySelector(".js-ren-tile-image-popup-ok")
            .addEventListener("click", () => popup.closeWindow());

        content.addEventListener("keydown", e => {

            e.stopPropagation();

            if (e.key === "Escape" || (e.key === "Enter" && e.target.tagName !== "BUTTON")) {

                e.preventDefault();

                if (e.key === "Enter") {
                    applyAddress();
                }
                else {

                    // Closing the window mustn't apply an address that was only being typed.
                    addressInput.value = imageUrl || "";
                }

                popup.closeWindow();
            }
        });

        addressInput.value = imageUrl || "";
        content.querySelector(".js-ren-tile-image-popup-images").append(imagePicker.element);
        contentContainer.appendChild(content);
    };

    Ren.PopupWindow(
        "ren-tile-image-popup",
        renderContent,
        title,
        {
            width: 420,
            height: 320,
            centred: false,
            centredOnPoint: centredOnPoint || null,
            isResizable: false,
            verticalScrollbar: false,
            horizontalScrollbar: false
        }
    );
};
